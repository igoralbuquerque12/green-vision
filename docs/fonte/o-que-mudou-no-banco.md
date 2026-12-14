::capa
GreenVision
O que mudou no banco de dados
Comparação entre o protótipo anterior e o banco atual
Versão 1, dezembro de 2026
::fim

# Sumário

1. Por que o banco mudou
2. Como era o banco anterior
3. Problemas encontrados
4. O banco novo, em uma visão geral
5. De onde para onde, tabela por tabela
6. O que ficou de fora e como incluir no futuro
7. Mudanças de tecnologia e de padrão

::quebra

# 1. Por que o banco mudou

O banco de dados anterior foi desenhado antes de existirem dados reais. Quando chegaram os arquivos da indústria, tentamos encaixar cada número em uma coluna do banco, e não deu. Alguns exemplos concretos:

- Chegaram 107 testes de curva I-V da usina Ituiutaba I, um por string. O banco anterior não tinha a tabela "string": a menor coisa que ele conhecia era o inversor. Não havia onde guardar esses testes dizendo de qual string era cada um.
- Cada teste traz uma curva com 500 pontos de tensão e corrente. No banco anterior a curva era uma única coluna que guardava um único número.
- O portal do inversor traz a energia gerada no dia (504,5 kWh em 10/03/2026, na UFV CLAM 05 MARIA). Não havia coluna para energia.
- O fator de forma medido foi 0,71. A coluna que deveria guardá-lo aceitava só números inteiros, então o valor viraria 1.
- Quase todas as colunas eram obrigatórias, mas os arquivos reais trazem várias colunas sempre vazias (tensão e corrente do lado da rede, por exemplo). A gravação seria recusada.

Corrigir esses pontos um a um mudaria quase todas as tabelas. Ficou mais simples e mais seguro redesenhar o banco a partir dos arquivos reais, aproveitando as ideias boas do protótipo.

Este documento mostra como era, o que estava errado, como ficou e o que foi deixado de fora de propósito.

# 2. Como era o banco anterior

Existiam, na verdade, dois desenhos diferentes para o mesmo projeto.

## 2.1 O dicionário de dados (MySQL)

O "Protótipo do Dicionário de Dados", nas versões 1 e 2, e o script que acompanha a versão 2 descrevem um banco MySQL com seis tabelas:

| Tabela | O que pretendia guardar | Colunas |
|---|---|---|
| usina | As usinas. | usi_id, usi_descrição, usi_uf, usi_cidade, usi_capacidade_prod |
| inversor | Os inversores. | inv_id, inv_id_usina, inv_descrição, inv_uf, inv_cidade, inv_capacidade_prod |
| eletrica | Tensão, corrente, potência e polaridade da string. | ele_id, ele_id_usina, ele_id_inversor, ele_vdc, ele_ldc, ele_wdc, ele_pol, ele_datahora |
| performance | Curva I-V, Voc, Isc, MPP, fator de forma e PR. | per_id, per_id_usina, per_id_inversor, per_curva, per_voc, per_lsc, per_mpp, per_fill_factor, per_perf_ratio, per_datahora |
| ambiental | Irradiância, temperaturas e vento. | amb_id, amb_id_usina, amb_id_inversor, amb_irradiação, amb_temp_ambiente, amb_temp_modulo, amb_veloc_dir_vento, amb_datahora |
| qualidade | Isolamento, aterramento e continuidade. | qua_id, qua_id_usina, qua_id_inversor, qua_resist_isolamento, qua_resist_aterramento, qua_cont_condutores, qua_datahora |

Da versão 1 para a versão 2 mudou a forma de identificar as medições. Na versão 1, uma medição era identificada pela combinação usina, inversor e data/hora. Na versão 2, cada tabela ganhou um número próprio (ele_id, per_id...), mas sem numeração automática: quem gravasse teria que inventar o número.

## 2.2 O esquema do documento GreenVision (PostgreSQL)

O documento "Sistema SCADA para Monitoramento de Strings Fotovoltaicas" traz outro desenho, em PostgreSQL, com três tabelas pensadas para dados em tempo real:

| Tabela | O que pretendia guardar |
|---|---|
| inverter_data | Potências CC e CA, tensão e corrente CA, frequência, eficiência, temperatura e energia do dia de cada inversor. |
| mppt_data | Tensão, corrente e potência de cada entrada, além de Voc, Isc e PR. |
| alarms | Alarmes, com tipo, mensagem, gravidade e se foi reconhecido. |

Esses dois desenhos não conversam entre si: nomes, tabelas, tipos e até o sistema de banco de dados são diferentes. Não havia uma versão oficial.

# 3. Problemas encontrados

## 3.1 Na estrutura

**Não existia a string.** O projeto é sobre monitorar strings, mas o banco parava no inversor. A tabela eletrica dizia guardar a "tensão da string", mas só sabia de qual inversor era a medição. Em Ituiutaba I cada inversor tem 24 strings; não havia como saber de qual delas era o número.

**Não existia a entrada do inversor (MPPT).** O portal entrega os dados por entrada: Udc-1, Udc-2 e assim por diante. O documento GreenVision trata string e entrada como se fossem a mesma coisa ("String N, MPPT N"), mas na prática uma entrada costuma receber várias strings.

**A curva I-V cabia em um número.** A coluna per_curva era do tipo decimal(6,4), que guarda um único número de até 99,9999. Uma curva real tem 500 pares de tensão e corrente.

**Coisas diferentes na mesma tabela.** A tabela performance misturava valores do teste de campo (curva, Voc, Isc, MPP, feitos uma vez por ano, string por string) com o PR, que é um indicador da usina calculado todo dia. São frequências e origens diferentes; as linhas ficariam sempre pela metade.

**Clima ligado ao inversor.** A tabela ambiental pertencia a um inversor. Mas o clima é da usina (de uma estação meteorológica) ou do momento de um teste (do sensor do traçador de curva). Não é do inversor.

**Faltava o principal do portal.** Não havia energia gerada (kWh), potência do lado da rede, temperatura do inversor nem situação do equipamento, que são justamente os dados que o portal fornece.

**Sem origem e sem proteção contra repetição.** Não havia registro de qual arquivo trouxe cada dado, então não dava para desfazer uma importação errada. E nada impedia gravar o mesmo dado duas vezes: importar o mesmo arquivo de novo duplicaria tudo. Os dois arquivos do portal de 10/03/2026 (de 30 em 30 minutos e de hora em hora) cobrem o mesmo dia e o mesmo inversor, então isso aconteceria logo no primeiro uso.

**Inversor identificado por um número inventado.** Os arquivos reais identificam o inversor pelo número de série (A21C1512164) e por nomes como Inverter1 ou Inv1. O banco anterior usava um número inteiro definido à mão, sem lugar para o número de série.

**Informação repetida.** O inversor repetia a UF e a cidade da usina, e toda tabela de medição repetia a usina, embora o inversor já diga a que usina pertence. Informação repetida acaba ficando diferente em algum momento.

**Data e hora opcionais.** No script da versão 2, a data e hora das medições podia ficar vazia: seria possível gravar uma medição sem saber quando ela foi feita.

## 3.2 Nos tipos e nos nomes das colunas

| Coluna antiga | Problema | Exemplo com dado real |
|---|---|---|
| per_fill_factor (int) | Aceita só número inteiro. | O fator de forma 0,71 viraria 1. |
| per_perf_ratio (int) | Aceita só número inteiro. | 90,6% viraria 91; se gravado como 0,906, viraria 1. |
| per_curva (decimal(6,4)) | Guarda um número só. | A curva da string Inv1-S1 tem 500 pontos. |
| per_mpp (smallint) | O ponto de máxima potência são três valores: potência, tensão e corrente. | Pmax 14.200,7 W, Vmpp 818,8 V e Impp 17,34 A. |
| ele_vdc (smallint) e temperaturas (smallint) | Não guardam casas decimais. | 638,90 V viraria 639; 56,4 °C viraria 56. |
| amb_veloc_dir_vento (smallint) | Duas grandezas (velocidade e direção do vento) em uma coluna. | Não há como guardar "3,2 m/s vindo de 120°" num número só. |
| qua_cont_condutores (int) | Continuidade é sim ou não (ou um valor em ohms). | |
| usi_capacidade_prod e inv_capacidade_prod ("em kWh") | Unidade errada: capacidade é potência (kWp ou kW), não energia (kWh). | A UFV CLAM 05 MARIA tem cerca de 75 kWp cadastrados no portal. |
| usi_uf (varchar(20)) | UF tem duas letras. | MG. |
| ele_ldc e per_lsc | Erro de digitação: é Idc e Isc, com a letra i, não L. | |
| usi_descrição, inv_descrição, amb_irradiação | Acento no nome da coluna, o que costuma dar problema em programas e ferramentas de banco. | |
| Quase todas as medições como NOT NULL (obrigatórias) | Os arquivos reais trazem colunas vazias. | Tensão CA e corrente CA vieram vazias em todas as 48 linhas do portal; o segundo sensor de temperatura veio como "=NA()" nos 107 testes. |
| ele_datahora e similares (datetime) | Sem fuso horário. | Os arquivos de curva I-V informam GMT-3; misturar fontes sem fuso gera horários errados. |
| Dicionário v2, qua_id | Descrição copiada de outra tabela ("Identificador da tabela Ambiente"). | |

# 4. O banco novo, em uma visão geral

O banco novo tem dez tabelas, em três grupos:

| Grupo | Tabelas |
|---|---|
| Cadastro (a usina física) | usina, inversor, entrada_mppt, string_fv |
| Origem e acesso | importacao, usuario |
| Medições | leitura_inversor, leitura_mppt, ensaio_iv, ponto_iv |

Os princípios que guiaram o desenho:

- só existe tabela para o que tem dado real hoje;
- cada coisa física tem sua tabela, e cada uma aponta para quem ela pertence (string pertence a inversor, inversor pertence a usina);
- monitoramento contínuo (portal) e teste de campo (curva I-V) ficam em tabelas separadas;
- toda medição aponta para o arquivo de onde veio;
- regras de "não pode repetir" impedem dados duplicados;
- o que o arquivo pode não trazer é opcional, e vazio significa "não informado", nunca zero.

O documento "GreenVision: como funciona" descreve cada tabela coluna por coluna.

# 5. De onde para onde, tabela por tabela

Nas tabelas a seguir, "removida" quer dizer que a coluna não existe mais, e "nova" quer dizer que ela não existia antes.

## 5.1 usina continua usina

| Antes | Depois | Motivo |
|---|---|---|
| usi_id | id | Agora numerado automaticamente. |
| usi_descrição | nome | Sem acento. Passou a ser único: é pelo nome que o sistema reconhece a usina nos arquivos. |
| usi_uf (até 20 letras) | uf (2 letras) | UF tem duas letras. Opcional, porque os arquivos não informam. |
| usi_cidade | cidade | Opcional, pelo mesmo motivo. Preenchida na tela da usina. |
| usi_capacidade_prod (inteiro, "kWh") | potencia_kwp | Unidade corrigida para kWp e com casas decimais. Opcional. |
| (nova) | latitude e longitude | Vêm do arquivo de curva I-V. |
| (nova) | criado_em | Data de cadastro. |

## 5.2 inversor continua inversor

| Antes | Depois | Motivo |
|---|---|---|
| inv_id e inv_id_usina (chave dupla) | id | Número automático e único. A regra "não pode haver dois inversores com o mesmo nome na mesma usina" substitui a chave dupla. |
| inv_id_usina | usina_id | Mesma função, nome no padrão novo. |
| inv_descrição | nome | Sem acento. Guarda o nome usado nos arquivos (Inverter1, Inv1). |
| inv_uf, inv_cidade | removidas | Já estão na usina. |
| inv_capacidade_prod | removida | Nenhum arquivo traz esse dado. Pode voltar quando houver fonte. |
| (nova) | numero_serie | Como o portal identifica o inversor (A21C1512164). Único. |
| (nova) | criado_em | Data de cadastro. |

## 5.3 Tabelas novas de cadastro: entrada_mppt e string_fv

**entrada_mppt** (nova) guarda as entradas de cada inversor: id, inversor_id e numero. Existe porque o portal entrega os dados por entrada.

**string_fv** (nova) guarda as strings: id, inversor_id, numero, entrada_mppt_id (a qual entrada está ligada, quando se souber), qtd_modulos, fabricante_modulo e modelo_modulo. Existe porque os testes de curva I-V são feitos string por string.

## 5.4 eletrica foi dividida em leitura_inversor e leitura_mppt

A tabela eletrica tentava guardar dados da string, mas o portal entrega dados do inversor inteiro e de cada entrada. Por isso ela virou duas tabelas: uma para o inversor e outra para as entradas.

| Antes | Depois | Motivo |
|---|---|---|
| ele_id | id (nas duas tabelas) | Numerado automaticamente. |
| ele_id_usina | removida | O inversor já diz a usina. |
| ele_id_inversor | leitura_inversor.inversor_id e leitura_mppt.entrada_mppt_id | A leitura de entrada aponta para a entrada, que aponta para o inversor. |
| ele_vdc (inteiro) | leitura_mppt.tensao_v | Com casas decimais e por entrada. |
| ele_ldc | leitura_mppt.corrente_a | Nome corrigido (é I, de corrente). |
| ele_wdc (inteiro, W) | leitura_inversor.potencia_dc_kw | O portal informa a potência CC total em kW. A potência de cada entrada é calculada (tensão vezes corrente), não gravada. |
| ele_pol | removida | Nenhum arquivo traz polaridade. Ver seção 6.4. |
| ele_datahora (opcional, sem fuso) | data_hora (obrigatória, com fuso) | Toda medição precisa de horário, e o fuso evita confusão. |
| (nova) | energia_dia_kwh, potencia_ac_kw, tensao_ac_v, corrente_ac_a, temperatura_interna_c, status_codigo, horas_equivalentes_dia | Dados que o portal entrega e não tinham lugar. |
| (nova) | importacao_id | De qual arquivo veio. |

Também passou a valer a regra: uma leitura por inversor (ou por entrada) em cada horário.

## 5.5 performance virou ensaio_iv e ponto_iv

A tabela performance foi substituída por duas: ensaio_iv, com o resumo de cada teste de curva, e ponto_iv, com os pontos da curva.

| Antes | Depois | Motivo |
|---|---|---|
| per_id | ensaio_iv.id | Numerado automaticamente. |
| per_id_usina | removida | A string já leva ao inversor, que leva à usina. |
| per_id_inversor | string_id | O teste é feito na string, não no inversor. |
| per_curva (um número) | tabela ponto_iv | Um ponto por linha: ensaio_id, ordem, tensao_v, corrente_a, potencia_w. |
| per_voc (inteiro) | voc_v e voc_previsto_v | Com casas decimais, e com o valor previsto ao lado do medido. |
| per_lsc | isc_a e isc_previsto_a | Nome corrigido; medido e previsto. |
| per_mpp (um número) | pmax_w, vmpp_v, impp_a e os três previstos | O ponto de máxima potência são três valores. |
| per_fill_factor (inteiro) | fator_forma | Número com casas decimais, calculado pelo sistema. |
| per_perf_ratio (inteiro) | desempenho_pct | É o desempenho do teste (medido dividido pelo previsto), que vem no arquivo. O PR da usina é outra coisa e ficou de fora (seção 6.5). |
| per_datahora | data_hora | Obrigatória e com fuso. |
| (nova) | irradiancia_wm2, temperatura_modulo_c, temperatura_celula_c, inclinacao_graus | As condições do momento do teste, que o arquivo traz e que são necessárias para entender o resultado. |
| (nova) | identificacao_origem, equipamento, importacao_id | De onde veio o teste. |

## 5.6 ambiental e qualidade saíram

Nenhum arquivo recebido traz esses dados, por isso as tabelas não foram criadas. A irradiância e a temperatura do módulo no momento de cada teste de curva continuam guardadas, mas em ensaio_iv, que é onde elas fazem sentido. O restante está explicado na seção 6.

## 5.7 Tabelas novas de origem e acesso: importacao e usuario

**importacao** (nova) registra cada arquivo que entrou: nome, tipo, impressão digital do conteúdo, tamanho, usina, quem enviou, quantos registros gerou, avisos e data. Permite saber a origem de cada número, impedir que o mesmo arquivo entre duas vezes e desfazer uma importação inteira.

**usuario** (nova) guarda quem pode entrar no sistema, com a senha embaralhada.

## 5.8 E o esquema do documento GreenVision

| Antes | Depois |
|---|---|
| inverter_data | leitura_inversor. potencia_total_dc virou potencia_dc_kw; potencia_saida_ac virou potencia_ac_kw; tensao_ac, corrente_ac, temperatura e energia_dia ganharam a unidade no nome. frequencia foi removida (nenhum arquivo traz). eficiencia foi removida porque pode ser calculada (potência CA dividida pela CC). |
| mppt_data | leitura_mppt, com tensão e corrente. A potência é calculada. Voc, Isc e PR saíram daqui: Voc e Isc vêm do teste de campo e estão em ensaio_iv; o PR ficou de fora. |
| alarms | Ficou de fora (seção 6.3). |

# 6. O que ficou de fora e como incluir no futuro

A regra foi não criar tabela sem dado de verdade para preencher. Tabela vazia confunde quem consulta o banco e acaba sendo desenhada errado, porque ninguém sabe ainda como o dado vai chegar. Abaixo está o que ficou de fora, por quê, e um desenho inicial para quando o dado existir.

## 6.1 Dados de estação meteorológica

O que eram: irradiância, temperatura ambiente, temperatura dos módulos e vento, medidos continuamente.

Por que ficou de fora: nenhum arquivo recebido vem de uma estação meteorológica. As únicas medições de clima que existem hoje são as do sensor do traçador de curva, no momento de cada teste, e essas já estão guardadas em ensaio_iv.

O que seria necessário: uma exportação da estação com data e hora e as medições. Proposta de tabela, ligada à usina (não ao inversor):

| Coluna | O que é | Unidade |
|---|---|---|
| id | Número da leitura. | |
| usina_id | A usina. | |
| data_hora | Data e hora, com fuso. | |
| irradiancia_wm2 | Sol no plano das placas. | W/m² |
| temperatura_ambiente_c | Temperatura do ar. | °C |
| temperatura_modulo_c | Temperatura das placas. | °C |
| vento_velocidade_ms | Velocidade do vento. | m/s |
| vento_direcao_graus | De onde vem o vento (0° = norte). | graus |
| importacao_id | O arquivo de onde veio. | |

Nome sugerido: leitura_clima, com a regra de uma leitura por usina em cada horário.

## 6.2 Qualidade: isolamento, aterramento e continuidade

O que eram: resultados de ensaios elétricos feitos em campo com aparelhos próprios (megômetro, terrômetro).

Por que ficou de fora: nenhum arquivo traz esses ensaios. O software do traçador de curva tem um campo para limite de isolamento, mas nenhuma medição de isolamento foi feita nos arquivos recebidos.

O que seria necessário: o arquivo ou relatório desses ensaios. Proposta de tabela (nome sugerido: ensaio_qualidade), ligada à string ou ao inversor ensaiado:

| Coluna | O que é | Unidade |
|---|---|---|
| id | Número do ensaio. | |
| string_id ou inversor_id | O que foi ensaiado. | |
| data_hora | Quando. | |
| resistencia_isolamento_mohm | Resistência de isolamento. | MΩ |
| resistencia_aterramento_ohm | Resistência de aterramento. | Ω |
| continuidade_ok | Se a continuidade dos condutores foi aprovada. | sim ou não |
| polaridade_ok | Se a polaridade estava correta. | sim ou não |
| equipamento | Aparelho usado. | |
| importacao_id | O arquivo de onde veio. | |

## 6.3 Alarmes

O que eram: os eventos de falha registrados pelo inversor ou detectados pelo sistema.

Por que ficou de fora: nenhum arquivo de alarmes foi recebido, e o sistema hoje não monitora em tempo real, então não há quem gere alarmes automaticamente.

O que seria necessário: a exportação do histórico de alarmes do portal. Proposta (nome sugerido: alarme): id, inversor_id, inicio, fim, codigo, descricao, gravidade, reconhecido (sim ou não) e importacao_id.

## 6.4 Polaridade

Era uma coluna da tabela eletrica. Polaridade é uma verificação feita na instalação ou na manutenção (os fios positivo e negativo estão no lugar certo?), não uma medição contínua. Se esse dado vier, o lugar dele é o ensaio de qualidade (coluna polaridade_ok, na seção 6.2).

## 6.5 PR (Performance Ratio)

O PR compara a energia que a usina gerou com a energia que ela deveria gerar com o sol que realmente fez. A conta é: energia gerada dividida por (potência instalada vezes a irradiação do período). Por exemplo, com 504,5 kWh gerados, 75 kWp instalados e uma irradiação hipotética de 7,5 kWh/m² no dia, o PR seria 504,5 dividido por (75 vezes 7,5), ou seja, 0,90 (90%).

Por que ficou de fora: o cálculo precisa da irradiação medida continuamente na usina, que não existe nos dados atuais. O portal tem uma coluna de PR, mas ela veio vazia.

Como incluir: depois que existir a tabela de clima (seção 6.1), o PR pode ser calculado pelo sistema a partir dela, sem precisar de tabela própria.

## 6.6 Dados em tempo real

O documento GreenVision descreve uma coleta automática, direto do inversor (Modbus e MQTT). Hoje os dados chegam por arquivo. As tabelas de leitura já servem para receber dados automáticos; seria preciso um programa coletor gravando nelas e uma forma de registrar a origem desses dados, já que hoje toda leitura aponta para um arquivo importado.

## 6.7 Como incluir qualquer um desses itens

1. Conseguir um arquivo real de exemplo do dado.
2. Acrescentar a tabela no arquivo de estrutura do banco (prisma/schema.prisma) e gerar a migração.
3. Ensinar o importador a reconhecer e ler o novo tipo de arquivo, seguindo as mesmas sete etapas.
4. Criar a tela para mostrar o dado.
5. Atualizar os dois documentos.

# 7. Mudanças de tecnologia e de padrão

| Assunto | Antes | Agora |
|---|---|---|
| Sistema de banco de dados | MySQL no dicionário; PostgreSQL no documento GreenVision. | PostgreSQL, rodando em Docker junto com o sistema. Lida melhor com data e hora com fuso. |
| Nomes das colunas | Com acento e com prefixo da tabela (usi_descrição). | Sem acento e sem prefixo (nome). O nome da tabela já diz de onde é a coluna. |
| Unidade de medida | Só na documentação, e às vezes errada (capacidade em kWh). | No próprio nome da coluna: potencia_ac_kw, energia_dia_kwh, tensao_v. |
| Números | Muitas medições como números inteiros. | Medições com casas decimais. |
| Data e hora | Sem fuso e, na versão 2, opcional. | Sempre preenchida e com fuso. As telas mostram horário de Brasília. |
| Identificação das linhas | Número definido à mão (versão 2). | Número gerado pelo próprio banco. |
| Repetição de dados | Nada impedia. | Usina com nome único, número de série único, uma leitura por equipamento em cada horário, cada arquivo importado uma única vez. |
| Apagar dados | Sem relação entre o dado e sua origem. | Ao desfazer uma importação, o banco apaga em cadeia as medições dela e os pontos das curvas. |
| Mudanças na estrutura | Script único, aplicado à mão. | Cada mudança fica registrada em um arquivo de migração (pasta prisma/migrations) e é aplicada sozinha quando o sistema liga. O banco de desenvolvimento e o do servidor ficam sempre iguais. |
