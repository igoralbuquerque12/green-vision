::capa
GreenVision
Como o sistema funciona
Guia do sistema e do banco de dados
Versão 1, dezembro de 2026
::fim

# Sumário

1. O que é o GreenVision
2. Palavras que aparecem no sistema
3. De onde vêm os dados
4. O caminho de uma planilha até a tela
5. Como o banco de dados está organizado
6. Regras importantes
7. O que o sistema calcula
8. Como usar cada tela
9. Cuidados com os dados recebidos
10. O que ainda não está no sistema
11. Apêndice: instalação e manutenção

::quebra

# 1. O que é o GreenVision

O GreenVision é um sistema na internet que junta, num lugar só, os dados de usinas solares e mostra onde pode haver problema. Hoje ele trabalha com planilhas: alguém baixa os dados do equipamento, envia o arquivo pelo sistema, e o GreenVision confere, guarda e mostra em tabelas e gráficos.

Ele recebe dois tipos de arquivo:

- a exportação do portal de monitoramento do inversor, com leituras feitas ao longo do dia (por exemplo, a cada 30 minutos);
- o arquivo do traçador de curva I-V, um teste feito em campo por um técnico, string por string.

Com isso é possível acompanhar quanto uma usina gerou em um dia, ver como cada entrada do inversor se comportou e descobrir quais strings estão rendendo menos do que deveriam.

O que o sistema não faz hoje: ele não conversa direto com o inversor e não recebe dados em tempo real. Tudo chega por arquivo. O banco de dados, porém, foi desenhado para que no futuro os dados possam chegar sozinhos sem mudar a estrutura.

# 2. Palavras que aparecem no sistema

Este documento usa alguns termos técnicos. A tabela abaixo explica cada um com o mínimo de jargão possível.

| Termo | O que significa |
|---|---|
| Usina | O conjunto todo: placas, cabos, inversores. Exemplos reais: Ituiutaba I e UFV CLAM 05 MARIA. |
| Módulo | A placa solar. Em Ituiutaba I cada módulo é um Risen RSM132-8-660BMDG, de 660 W. |
| String | Uma fileira de módulos ligados um atrás do outro, como pilhas numa lanterna: as tensões se somam. Em Ituiutaba I cada string tem 26 módulos. |
| Inversor | O aparelho que recebe a energia das placas (corrente contínua) e a transforma na energia da rede elétrica (corrente alternada). Ele também mede e registra o que está acontecendo. |
| Entrada MPPT | Cada "porta" do inversor onde as strings são ligadas. Uma entrada pode receber uma ou várias strings. MPPT é o circuito que procura, o tempo todo, o ponto em que as placas entregam mais energia. |
| CC e CA | Corrente contínua (CC, em inglês DC) é a que sai das placas. Corrente alternada (CA, em inglês AC) é a da tomada e da rede. |
| Tensão, corrente e potência | Pense num cano de água. A tensão (V, volts) é a pressão. A corrente (A, ampères) é a quantidade de água passando. A potência (W, watts) é a pressão vezes a vazão: o quanto de trabalho aquilo realiza. |
| kW, kWh e kWp | kW é potência num instante, como a velocidade de um carro. kWh é energia acumulada, como a distância que o carro percorreu. kWp é a potência máxima das placas em condição de laboratório, como a velocidade máxima de fábrica. |
| Irradiância | Quanto sol está chegando na placa naquele momento, em W/m². Sol forte de meio-dia fica perto de 1.000 W/m². |
| Curva I-V | Uma espécie de eletrocardiograma da string. Mostra quanta corrente ela entrega em cada tensão, do curto-circuito até o circuito aberto. O formato da curva revela problemas. |
| Isc | Corrente de curto-circuito: a maior corrente que a string consegue dar (com tensão zero). |
| Voc | Tensão de circuito aberto: a maior tensão da string (com corrente zero). |
| Pmax, Vmpp e Impp | Pmax é a maior potência que a string entregou no teste. Vmpp e Impp são a tensão e a corrente nesse ponto. |
| Fator de forma | Mede o quanto a curva é "cheia". É a conta Pmax dividido por (Voc vezes Isc). Em Ituiutaba I a maioria das strings ficou entre 0,71 e 0,76. Valor baixo costuma indicar mau contato ou resistência a mais no caminho. |
| Desempenho | Potência medida dividida pela potência que o equipamento previa para aquele sol e aquela temperatura. 100% quer dizer que a string entregou exatamente o previsto. |
| Seguidor solar (tracker) | Estrutura que gira as placas ao longo do dia acompanhando o sol. Ituiutaba I tem seguidor: a inclinação medida foi de 26° às 11h, perto de 5° ao meio-dia e mais de 50° no fim da tarde. |
| Traçador de curva I-V | O aparelho portátil que o técnico liga em cada string para tirar a curva. Os arquivos de Ituiutaba I vieram de um Solmetric PVA-1500, da Fluke. |
| Portal de monitoramento | O site do fabricante do inversor, onde ficam guardadas as leituras. É dele que se baixa a planilha. |

# 3. De onde vêm os dados

## 3.1 Portal do inversor

O portal do fabricante guarda as leituras do inversor e permite baixar uma planilha por dia. Cada linha é um horário. O exemplo real usado no projeto é da usina UFV CLAM 05 MARIA, no dia 10/03/2026, com uma linha a cada 30 minutos (48 linhas no dia).

As colunas que o GreenVision aproveita são estas:

| Coluna no arquivo | O que traz |
|---|---|
| Nome da usina | Nome da usina no portal. |
| Horário | Data e hora da leitura. |
| Nome do dispositivo (Inversor) e S/N do dispositivo | Nome e número de série do inversor (no exemplo, Inverter1, A21C1512164). |
| Status do dispositivo | Código de situação do inversor (no exemplo, sempre 1). |
| Geração de energia (kWh) | Energia gerada desde a meia-noite. É um total que só cresce ao longo do dia. |
| Potência ativa total (kW) | Potência que o inversor estava entregando para a rede naquele instante. |
| Potência total de CC (kW) | Potência que estava chegando das placas naquele instante. |
| Udc-1 a Udc-4 (V) e Idc-1 a Idc-4 (A) | Tensão e corrente de cada entrada MPPT. |
| Tensão CA (V) e Corrente CA (A) | Tensão e corrente do lado da rede. No exemplo vieram sempre vazias. |
| Temperatura interna da máquina | Temperatura dentro do inversor. |
| Horas de equivalência de energia diária | Quantas horas a usina teria que funcionar a plena potência para gerar a energia do dia. |

No dia do exemplo a usina gerou 504,5 kWh. Das 10h30 às 15h, com sol, a potência ficou parada em torno de 75 kW: é o limite do inversor, que não entrega mais do que isso mesmo quando as placas poderiam.

Existe também uma versão do mesmo arquivo com uma linha por hora e com dois blocos empilhados: primeiro 24 linhas com o resumo da usina, depois 24 linhas do inversor. O GreenVision entende esse formato também e ignora o bloco de resumo, porque os mesmos números já vêm nas linhas do inversor.

## 3.2 Traçador de curva I-V

Cada arquivo é o teste de uma string. O exemplo real é a usina Ituiutaba I, testada em 03/03/2025: são 107 arquivos, um por string (inversores 1 a 4 com 24 strings cada e o inversor 5 com 11).

Cada arquivo traz:

- a identificação do teste: data, hora com fuso (por exemplo, 11:08:10 AM, GMT-3), nome do projeto (Ituiutaba I) e local (Inv1-S1, ou seja, inversor 1, string 1);
- cinco valores medidos (Pmax, Vmpp, Impp, Voc e Isc) e os mesmos cinco valores previstos pelo equipamento;
- as condições na hora do teste: irradiância, temperatura do módulo medida por um sensor encostado na placa, temperatura estimada da célula e inclinação da placa;
- o desempenho calculado pelo equipamento;
- os dados da string: fabricante e modelo do módulo, quantidade de módulos;
- a curva completa, com 500 pontos de tensão, corrente e potência.

Exemplo, string Inv1-S1: a potência medida foi 14.200,7 W e a prevista era 15.670,5 W, então o desempenho foi de 90,6%. Na hora do teste o sol estava em 1.046 W/m² e o módulo a 56,4 °C.

O software do equipamento também gera prints de tela e um arquivo de projeto próprio. Esses não são importados: o GreenVision lê apenas as planilhas.

## 3.3 As duas origens hoje não se cruzam

Os arquivos do portal e os de curva I-V que temos hoje são de usinas diferentes e de datas diferentes. Por isso o sistema trata cada usina separadamente. Quando chegarem os dois tipos de arquivo da mesma usina, eles vão aparecer juntos na página dela.

## 3.4 Formatos aceitos

O sistema aceita arquivos CSV, XLSX e XLS (Excel), de até 20 MB cada. Pode enviar vários de uma vez, e até uma pasta inteira: o sistema separa as planilhas e ignora o resto (imagens, por exemplo).

# 4. O caminho de uma planilha até a tela

Cada arquivo é tratado sozinho e passa por sete etapas, sempre nesta ordem. Se qualquer etapa encontrar um problema, o processo para ali e nada daquele arquivo é gravado. Não existe importação pela metade.

| Etapa | O que é conferido | Exemplo de problema |
|---|---|---|
| 1. Recebimento do arquivo | Se a extensão é aceita (CSV, XLSX ou XLS), se o arquivo não está vazio e se tem até 20 MB. | O arquivo enviado é um PDF. |
| 2. Leitura do arquivo | Se o conteúdo pode ser aberto e lido como planilha. | A planilha está corrompida ou protegida por senha. |
| 3. Identificação do tipo de arquivo | Se é uma exportação do portal do inversor ou um arquivo de curva I-V. | O arquivo é uma planilha de outro assunto. |
| 4. Conferência das colunas | Se as colunas obrigatórias estão presentes. | Falta a coluna Horário. |
| 5. Validação dos dados | Linha por linha: datas que existem, números que são números, identificação de inversor e string que faz sentido. | Na linha 14, a coluna Udc-1(V) tem o texto "abc" no lugar de um número. |
| 6. Verificação de duplicidade | Se aquele mesmo arquivo já foi importado antes, ou se tudo o que ele traz já está no banco. | O arquivo já entrou no sistema na semana passada. |
| 7. Gravação no banco de dados | Grava tudo de uma vez. | O banco de dados estava fora do ar. |

Quando dá errado, a tela mostra, para aquele arquivo: em que etapa falhou (por exemplo, "Falhou na etapa 4 de 7: Conferência das colunas"), o motivo em uma frase, os detalhes (por exemplo, a lista de linhas com problema) e o que fazer para resolver.

Quando dá certo, a tela mostra um resumo do que foi gravado e, se houver, avisos. Aviso não impede a importação. Ele só informa algo que vale saber, como:

- colunas que vieram sempre vazias;
- linhas de resumo da usina que foram ignoradas;
- leituras que já existiam no banco e por isso não foram gravadas de novo;
- testes de curva feitos com pouco sol ou com desempenho acima de 100%, que merecem ser repetidos.

# 5. Como o banco de dados está organizado

## 5.1 Visão geral

O banco de dados é onde tudo fica guardado. Ele é formado por tabelas, parecidas com planilhas: cada tabela guarda um tipo de coisa, e cada linha é um item.

São dez tabelas, divididas em três grupos:

| Grupo | Tabelas | O que guardam |
|---|---|---|
| Cadastro | usina, inversor, entrada_mppt, string_fv | A usina como ela é fisicamente: quem pertence a quem. |
| Origem e acesso | importacao, usuario | Quais arquivos entraram, quando e por quem; quem pode entrar no sistema. |
| Medições | leitura_inversor, leitura_mppt, ensaio_iv, ponto_iv | Os números que vieram dos arquivos. |

As tabelas se ligam assim:

| Tabela | Pertence a | Uma linha representa |
|---|---|---|
| usina | (nenhuma) | Uma usina. |
| inversor | usina | Um inversor daquela usina. |
| entrada_mppt | inversor | Uma entrada do inversor. |
| string_fv | inversor (e, quando se souber, a uma entrada) | Uma string. |
| leitura_inversor | inversor e importacao | O inversor num horário. |
| leitura_mppt | entrada_mppt e importacao | Uma entrada num horário. |
| ensaio_iv | string_fv e importacao | Um teste de curva I-V de uma string. |
| ponto_iv | ensaio_iv | Um ponto da curva daquele teste. |
| importacao | usina e usuario | Um arquivo que entrou no sistema. |
| usuario | (nenhuma) | Uma pessoa com acesso. |

Lendo de cima para baixo: uma usina tem vários inversores; cada inversor tem várias entradas e várias strings; cada entrada tem uma leitura por horário; cada string pode ter vários testes; cada teste tem cerca de 500 pontos. Toda medição sabe de qual arquivo veio.

## 5.2 Como ler os nomes

Os nomes seguem sempre o mesmo padrão, para não haver dúvida:

- tudo em português, em minúsculas e sem acento, com as palavras separadas por sublinhado (por exemplo, `energia_dia_kwh`);
- a unidade de medida vai no fim do nome: `_kw` (quilowatt), `_kwh` (quilowatt-hora), `_v` (volts), `_a` (ampères), `_w` (watts), `_c` (graus Celsius), `_pct` (porcentagem), `_wm2` (watts por metro quadrado), `_graus` (ângulo);
- toda tabela tem uma coluna `id`, um número criado automaticamente que identifica a linha;
- uma coluna terminada em `_id` aponta para uma linha de outra tabela. Por exemplo, `inversor.usina_id` diz a qual usina o inversor pertence;
- `criado_em` é o momento em que a linha foi gravada.

Nas tabelas a seguir, a coluna "Obrigatório" diz se o valor precisa existir. Quando o arquivo não traz uma informação opcional, ela fica vazia. Vazio não é zero: vazio quer dizer "não informado".

## 5.3 Tabela usina

Guarda cada usina. É criada sozinha na primeira importação que cita a usina; cidade, UF e potência podem ser completadas depois na página da usina.

Exemplo: Ituiutaba I, latitude -19, longitude -49,4 (essas duas vieram do arquivo de curva I-V).

| Coluna | O que é | Unidade | Obrigatório |
|---|---|---|---|
| id | Número da usina no sistema. | | Sim |
| nome | Nome da usina, como aparece nos arquivos. Não pode repetir. | | Sim |
| cidade | Cidade. | | Não |
| uf | Estado, com duas letras (por exemplo, MG). | | Não |
| latitude | Posição norte-sul. | graus | Não |
| longitude | Posição leste-oeste. | graus | Não |
| potencia_kwp | Potência instalada das placas. | kWp | Não |
| criado_em | Quando foi cadastrada. | data e hora | Sim |

## 5.4 Tabela inversor

Guarda cada inversor e a qual usina ele pertence. Dentro de uma mesma usina, dois inversores não podem ter o mesmo nome. O número de série, quando existe, também não pode repetir em lugar nenhum.

Exemplos: na UFV CLAM 05 MARIA, o inversor Inverter1, número de série A21C1512164. Em Ituiutaba I, os inversores Inv1 a Inv5, sem número de série, porque o arquivo de curva I-V não informa.

| Coluna | O que é | Unidade | Obrigatório |
|---|---|---|---|
| id | Número do inversor no sistema. | | Sim |
| usina_id | A usina a que pertence. | | Sim |
| nome | Nome do inversor nos arquivos (Inverter1, Inv1). | | Sim |
| numero_serie | Número de série do fabricante. | | Não |
| criado_em | Quando foi cadastrado. | data e hora | Sim |

## 5.5 Tabela entrada_mppt

Guarda as entradas de cada inversor. É preenchida sozinha a partir das colunas Udc e Idc do portal: se o arquivo traz Udc-1 a Udc-4, o inversor ganha as entradas 1, 2, 3 e 4.

Exemplo: entrada 1 do Inverter1.

| Coluna | O que é | Unidade | Obrigatório |
|---|---|---|---|
| id | Número da entrada no sistema. | | Sim |
| inversor_id | O inversor a que pertence. | | Sim |
| numero | Número da entrada no inversor (1, 2, 3...). Não repete no mesmo inversor. | | Sim |

## 5.6 Tabela string_fv

Guarda cada string. O nome tem "fv" (fotovoltaica) porque a palavra "string", sozinha, tem outro significado em programação e causaria confusão.

Exemplo: string 1 do Inv1 de Ituiutaba I, com 26 módulos Risen Energy RSM132-8-660BMDG.

| Coluna | O que é | Unidade | Obrigatório |
|---|---|---|---|
| id | Número da string no sistema. | | Sim |
| inversor_id | O inversor a que está ligada. | | Sim |
| numero | Número da string no inversor (1 a 24, por exemplo). Não repete no mesmo inversor. | | Sim |
| entrada_mppt_id | A entrada do inversor em que a string está ligada. Hoje nenhum arquivo informa isso, então fica vazio. | | Não |
| qtd_modulos | Quantos módulos a string tem. | módulos | Não |
| fabricante_modulo | Fabricante do módulo. | | Não |
| modelo_modulo | Modelo do módulo. | | Não |

## 5.7 Tabela importacao

Guarda cada arquivo que entrou com sucesso. É o que permite saber de onde veio cada número e desfazer uma importação inteira.

A coluna `hash_arquivo` é a impressão digital do arquivo: um código calculado a partir do conteúdo. Dois arquivos com o mesmo conteúdo têm a mesma impressão digital, mesmo que tenham nomes diferentes. É assim que o sistema percebe que um arquivo já foi importado.

Exemplo: o arquivo "Modelo 2.csv", do tipo portal do inversor, enviado pelo usuário admin, que gerou 48 leituras do inversor e 192 leituras de entradas (48 horários vezes 4 entradas).

| Coluna | O que é | Unidade | Obrigatório |
|---|---|---|---|
| id | Número da importação. | | Sim |
| nome_arquivo | Nome do arquivo enviado. | | Sim |
| tipo | PORTAL_INVERSOR ou CURVA_IV. | | Sim |
| hash_arquivo | Impressão digital do conteúdo. Não pode repetir. | | Sim |
| tamanho_bytes | Tamanho do arquivo. | bytes | Sim |
| usina_id | A usina a que os dados se referem. | | Não |
| usuario_id | Quem enviou. | | Não |
| registros | Quantas linhas de medição o arquivo gerou. | linhas | Sim |
| avisos | Os avisos mostrados no momento da importação. | | Não |
| criado_em | Quando foi importado. | data e hora | Sim |

## 5.8 Tabela usuario

Guarda as pessoas que podem entrar no sistema. A senha nunca é gravada como foi digitada: o sistema guarda apenas uma versão embaralhada dela (`senha_hash`), que serve para conferir a senha no login mas não permite descobri-la.

| Coluna | O que é | Unidade | Obrigatório |
|---|---|---|---|
| id | Número do usuário. | | Sim |
| nome | Nome que aparece no sistema. | | Sim |
| login | Usuário usado para entrar. Não pode repetir. | | Sim |
| senha_hash | Senha embaralhada. | | Sim |
| criado_em | Quando foi criado. | data e hora | Sim |

## 5.9 Tabela leitura_inversor

Guarda cada leitura do inversor que veio do portal. Só pode existir uma leitura por inversor em cada horário.

Exemplo real, Inverter1 em 10/03/2026 às 12:00: energia do dia 239,9 kWh; potência CA 74,94 kW; potência CC 76,26 kW; tensão e corrente CA vazias (o arquivo não trouxe); temperatura interna 53,8 °C; status 1; horas equivalentes 3,20.

| Coluna | O que é | Unidade | Obrigatório |
|---|---|---|---|
| id | Número da leitura. | | Sim |
| inversor_id | O inversor lido. | | Sim |
| data_hora | Data e hora da leitura, com fuso horário. | data e hora | Sim |
| energia_dia_kwh | Energia gerada desde a meia-noite até este horário. | kWh | Não |
| potencia_ac_kw | Potência entregue à rede neste instante. | kW | Não |
| potencia_dc_kw | Potência chegando das placas neste instante. | kW | Não |
| tensao_ac_v | Tensão do lado da rede. | V | Não |
| corrente_ac_a | Corrente do lado da rede. | A | Não |
| temperatura_interna_c | Temperatura dentro do inversor. | °C | Não |
| status_codigo | Código de situação informado pelo portal. | | Não |
| horas_equivalentes_dia | Horas de equivalência do dia até este horário. | h | Não |
| importacao_id | O arquivo de onde veio. | | Sim |

## 5.10 Tabela leitura_mppt

Guarda a tensão e a corrente de cada entrada do inversor em cada horário. Só pode existir uma leitura por entrada em cada horário.

Exemplo real, entrada 1 do Inverter1 em 10/03/2026 às 12:00: 647,6 V e 13,5 A.

| Coluna | O que é | Unidade | Obrigatório |
|---|---|---|---|
| id | Número da leitura. | | Sim |
| entrada_mppt_id | A entrada lida. | | Sim |
| data_hora | Data e hora da leitura, com fuso horário. | data e hora | Sim |
| tensao_v | Tensão da entrada. | V | Não |
| corrente_a | Corrente da entrada. | A | Não |
| importacao_id | O arquivo de onde veio. | | Sim |

## 5.11 Tabela ensaio_iv

Guarda o resumo de cada teste de curva I-V. Uma string pode ter vários testes ao longo do tempo, mas não dois no mesmo horário.

Exemplo real, string Inv1-S1 de Ituiutaba I, teste de 03/03/2025 às 11:08:10:

| Valor | Medido | Previsto |
|---|---|---|
| Pmax | 14.200,7 W | 15.670,5 W |
| Vmpp | 818,8 V | 862,3 V |
| Impp | 17,34 A | 18,17 A |
| Voc | 1.061,4 V | 1.076,5 V |
| Isc | 18,79 A | 19,62 A |

Ainda nesse teste: desempenho 90,6%; fator de forma 0,71; irradiância 1.046,3 W/m²; módulo a 56,4 °C; célula a 61,4 °C (estimada); inclinação 26,6°; identificação no arquivo "Inv1-S1"; equipamento E415F66D8D53.

| Coluna | O que é | Unidade | Obrigatório |
|---|---|---|---|
| id | Número do teste. | | Sim |
| string_id | A string testada. | | Sim |
| data_hora | Data e hora do teste, com fuso horário. | data e hora | Sim |
| pmax_w | Potência máxima medida. | W | Sim |
| vmpp_v | Tensão no ponto de potência máxima, medida. | V | Sim |
| impp_a | Corrente no ponto de potência máxima, medida. | A | Sim |
| voc_v | Tensão de circuito aberto, medida. | V | Sim |
| isc_a | Corrente de curto-circuito, medida. | A | Sim |
| pmax_previsto_w | Potência máxima prevista pelo equipamento. | W | Não |
| vmpp_previsto_v | Vmpp previsto. | V | Não |
| impp_previsto_a | Impp previsto. | A | Não |
| voc_previsto_v | Voc previsto. | V | Não |
| isc_previsto_a | Isc previsto. | A | Não |
| desempenho_pct | Potência medida dividida pela prevista. | % | Não |
| fator_forma | Pmax dividido por (Voc vezes Isc), calculado pelo GreenVision. | número entre 0 e 1 | Não |
| irradiancia_wm2 | Sol no momento do teste. | W/m² | Não |
| temperatura_modulo_c | Temperatura medida na parte de trás do módulo. | °C | Não |
| temperatura_celula_c | Temperatura da célula estimada pelo equipamento. | °C | Não |
| inclinacao_graus | Inclinação da placa medida no teste. | graus | Não |
| identificacao_origem | Como o arquivo identificava a string (por exemplo, Inv1-S1). | | Não |
| equipamento | Identificação do aparelho que fez o teste. | | Não |
| importacao_id | O arquivo de onde veio. | | Sim |

## 5.12 Tabela ponto_iv

Guarda cada ponto da curva de um teste. Um teste tem cerca de 500 pontos, gravados na mesma ordem em que o equipamento mediu. Essa ordem importa: perto do fim da curva a tensão às vezes oscila um pouco, e reordenar os pontos deformaria o desenho.

Exemplo real, primeiro ponto do teste Inv1-S1: 56,28 V, 18,79 A, 1.057,8 W.

| Coluna | O que é | Unidade | Obrigatório |
|---|---|---|---|
| ensaio_id | O teste a que o ponto pertence. | | Sim |
| ordem | Posição do ponto na sequência medida. | | Sim |
| tensao_v | Tensão. | V | Sim |
| corrente_a | Corrente. | A | Sim |
| potencia_w | Potência (tensão vezes corrente). | W | Sim |

# 6. Regras importantes

**O mesmo arquivo não entra duas vezes.** O sistema compara a impressão digital do arquivo com a de todos os que já entraram. Se for igual, a importação para na etapa 6 e a tela diz quando e por quem ele foi importado.

**Leituras repetidas ficam com a primeira.** Arquivos diferentes podem trazer o mesmo horário do mesmo inversor. Isso acontece com os dois arquivos do portal de 10/03/2026: o de 30 em 30 minutos e o de hora em hora cobrem o mesmo dia. Quando isso ocorre, a leitura que já estava no banco é mantida, a nova é ignorada e o sistema avisa quantas foram ignoradas. Por isso vale importar primeiro o arquivo mais completo (o de 30 minutos tem mais colunas que o de hora em hora).

Se todas as leituras de um arquivo já estiverem no banco, a importação é recusada na etapa 6, porque não haveria nada novo para gravar. É o que acontece ao enviar o arquivo de hora em hora depois do de 30 minutos: todos os horários cheios já existem. O mesmo vale para um teste de curva I-V que já está no banco (mesma string, mesmo dia e hora).

**Tudo ou nada.** Se um arquivo tem um erro em qualquer linha, nada dele é gravado. Corrija o arquivo e envie de novo.

**Desfazer.** No histórico de importações, o botão Desfazer apaga todas as medições que vieram daquele arquivo. Se com isso algum cadastro ficar sem nenhum dado (uma string sem testes, um inversor sem leituras, uma usina sem inversores), ele também é removido.

**A energia do portal é acumulada.** A coluna `energia_dia_kwh` é o total desde a meia-noite. Para saber quanto foi gerado em um intervalo, subtrai-se a leitura anterior. Exemplo: às 12:00 o total era 239,9 kWh e às 12:30 era 270,4 kWh, então naquela meia hora foram gerados 30,5 kWh.

**A potência é uma foto do instante.** A potência do portal mostra o que acontecia no minuto da leitura, não a média do intervalo. Às 08:30 de 10/03/2026 a potência era 20,27 kW, mas a energia gerada entre 08:00 e 08:30 foi 16,9 kWh, o que dá uma média de quase 34 kW. Passou uma nuvem bem na hora da leitura.

**Horário de Brasília.** O arquivo do portal não diz o fuso horário; o sistema considera horário de Brasília. O arquivo de curva I-V informa o fuso (GMT-3). Todas as telas mostram horário de Brasília.

**Como a usina e o inversor são reconhecidos.** A usina é reconhecida pelo nome escrito no arquivo. Por isso o nome precisa vir sempre igual: "Ituiutaba I" e "Ituiutaba 1" viram duas usinas diferentes. O inversor é reconhecido pelo número de série; quando o arquivo não traz número de série (caso da curva I-V), pelo nome dentro da usina.

**O que é ignorado de propósito.** As linhas de resumo da usina do arquivo de hora em hora (os mesmos números já vêm por inversor). A coluna AOI dos arquivos de curva I-V: ela depende da configuração do equipamento, que estava como estrutura fixa, quando a usina tem seguidor solar; por isso os valores vieram impossíveis, acima de 90°.

# 7. O que o sistema calcula

Alguns números não vêm prontos no arquivo e são calculados pelo GreenVision.

A energia de cada intervalo é a diferença entre a energia acumulada de uma leitura e a da leitura anterior, como no exemplo da seção 6.

A potência de cada entrada é a tensão vezes a corrente. Na entrada 1, às 12:00, 647,6 V vezes 13,5 A dá 8,74 kW.

O fator de forma é Pmax dividido por (Voc vezes Isc). Ele é calculado na importação e guardado em `fator_forma`. Para a string Inv1-S1, 14.200,7 dividido por (1.061,4 vezes 18,79) dá 0,71.

A classificação de cada teste de curva I-V segue as regras do item 7.1, logo abaixo.

O desempenho não é calculado pelo sistema: ele vem pronto do arquivo (potência medida dividida pela prevista). Os valores foram conferidos e batem com a conta.

## 7.1 Classificação dos testes de curva I-V

Cada teste recebe uma de quatro classificações. As regras são verificadas nesta ordem:

| Classificação | Quando | O que fazer |
|---|---|---|
| Remedir | Irradiância abaixo de 700 W/m², ou desempenho acima de 100%, ou arquivo sem desempenho. | Repetir o teste com sol forte e estável. O resultado não é confiável. |
| Crítica | Desempenho abaixo de 80%. | Inspecionar a string. |
| Atenção | Desempenho de 80% até menos de 90%. | Acompanhar e, se possível, inspecionar. |
| Boa | Desempenho de 90% ou mais. | Nada a fazer. |

Desempenho acima de 100% é fisicamente improvável: quase sempre quer dizer que o sol mudou entre a leitura do sensor e o teste da string (uma nuvem passando, por exemplo).

Com essas regras, as 107 strings de Ituiutaba I ficam assim: 89 boas, 9 em atenção, 3 críticas (Inv3-S6, Inv3-S7 e Inv3-S8, entre 75% e 78%) e 6 para remedir.

Os limites (90%, 80%, 100% e 700 W/m²) ficam guardados num único lugar do programa e podem ser ajustados pelo técnico, se a equipe de engenharia decidir outros valores.

# 8. Como usar cada tela

## 8.1 Entrar

Digite usuário e senha. A sessão dura sete dias; depois disso o sistema pede a senha de novo. O botão Sair, no alto da tela, encerra a sessão.

## 8.2 Usinas

Lista todas as usinas cadastradas. Clique no nome para abrir a página da usina. Uma usina aparece aqui sozinha depois da primeira importação que a menciona.

## 8.3 Página da usina

Mostra os dados da usina (cidade, UF, latitude, longitude e potência), que podem ser corrigidos e salvos ali mesmo. O nome não pode ser alterado, porque é por ele que o sistema reconhece a usina nos próximos arquivos.

Abaixo aparecem os inversores, com link para a página de cada um, e os testes de curva I-V das strings, com a classificação de cada teste (Boa, Atenção, Crítica ou Remedir). É possível filtrar por inversor e ordenar pelo desempenho, para ver primeiro as piores strings. Clique em um teste para abrir os detalhes.

## 8.4 Página do inversor

Escolha o dia. A tela mostra indicadores do dia (como a energia total) e gráficos de potência CA e CC, da energia acumulada e da tensão e corrente de cada entrada. Logo abaixo há uma tabela com a energia gerada em cada intervalo.

Se a soma das potências das entradas exportadas ficar bem abaixo da potência CC total, a tela avisa. Isso acontece hoje com a UFV CLAM 05 MARIA: as quatro entradas que vieram no arquivo explicam só cerca de 44% da potência CC, sinal de que o inversor tem mais entradas que o portal não exportou.

## 8.5 Página do teste de curva I-V

Mostra o gráfico da curva (corrente e potência conforme a tensão), os valores medidos ao lado dos previstos, as condições na hora do teste (sol, temperaturas, inclinação), a classificação com o motivo e de qual arquivo o teste veio.

## 8.6 Importar planilhas

Arraste os arquivos para a área indicada, ou clique para escolher arquivos ou uma pasta inteira. São aceitos CSV, XLSX e XLS. Os arquivos são enviados um de cada vez, e cada um ganha seu próprio resultado na tela: verde quando entrou, vermelho quando falhou.

Quando falhar, leia a etapa e o motivo. A própria mensagem diz o que fazer. Os outros arquivos da mesma remessa continuam sendo processados normalmente.

## 8.7 Histórico de importações

Lista todos os arquivos que entraram: quando, por quem, de que tipo, para qual usina, quantos registros e os avisos. O botão Desfazer remove tudo o que aquele arquivo trouxe, depois de pedir confirmação. Desfazer não tem volta, mas basta importar o arquivo de novo para recuperar os dados.

# 9. Cuidados com os dados recebidos

A análise dos arquivos que chegaram mostrou alguns pontos que dependem de quem fornece os dados. Vale pedir à indústria:

1. A exportação do portal com todas as entradas do inversor. Hoje vêm 4, e elas explicam só cerca de 44% da potência; pelos números, o inversor deve ter perto de 9 entradas.
2. A lista de qual string está ligada a qual entrada e a qual inversor. Sem ela, o campo `entrada_mppt_id` das strings fica vazio e não dá para comparar o teste de curva com o monitoramento.
3. Arquivos de curva I-V e do portal da mesma usina. Hoje são usinas diferentes, então não dá para cruzar as informações.
4. Repetir o teste da string Inv5-S5. O arquivo que veio foi feito com pouco sol (642 W/m²) e mostra 24%, mas o print de tela de uma medição anterior mostra 76% e uma curva deformada, que indica problema real.
5. Testar as strings que faltaram: Inv5 da S12 à S24 e todo o Inv6.
6. O significado dos códigos da coluna "Status do dispositivo".
7. Dados da estação meteorológica, se a usina tiver uma.
8. Confirmar que Ituiutaba I tem seguidor solar e corrigir essa configuração no software do traçador de curva.

# 10. O que ainda não está no sistema

Dados de estação meteorológica, ensaios de qualidade (isolamento, aterramento, continuidade), alarmes e o indicador PR da usina ficaram de fora desta versão, porque nenhum arquivo recebido traz esses dados. O documento "GreenVision: o que mudou no banco de dados" explica o motivo de cada um e como incluir no futuro.

# 11. Apêndice: instalação e manutenção

Esta parte é para quem cuida do servidor.

## 11.1 O que é preciso

Um servidor (VPS) com Docker e com o Traefik já funcionando, que é quem publica o sistema na internet com HTTPS. O GreenVision roda em dois contêineres: o sistema e o banco de dados PostgreSQL. O banco não fica exposto na internet; só o sistema conversa com ele.

## 11.2 Instalar

1. Copie a pasta `greenvision` para o servidor.
2. Dentro dela, copie o arquivo `.env.example` para `.env` e preencha as variáveis (tabela abaixo).
3. Dentro da pasta `greenvision`, rode o comando: docker compose up -d --build
4. Acesse o endereço greenvision.DOMINIO (por exemplo, greenvision.suaempresa.com.br) e entre com o usuário definido no `.env`.

| Variável | Para que serve | Exemplo |
|---|---|---|
| DOMINIO | Domínio principal. O sistema fica em greenvision.DOMINIO. | suaempresa.com.br |
| TRAEFIK_REDE | Nome da rede Docker em que o Traefik está. | traefik |
| TRAEFIK_ENTRYPOINT | Nome da porta de entrada HTTPS configurada no Traefik. | websecure |
| TRAEFIK_CERTRESOLVER | Nome do gerador de certificados configurado no Traefik. | letsencrypt |
| POSTGRES_SENHA | Senha do banco de dados. Use só letras e números. | (crie uma longa) |
| SESSION_SECRET | Texto aleatório usado para proteger o login. Mínimo de 32 caracteres. | (crie um longo) |
| ADMIN_NOME | Nome do usuário administrador. | Administrador |
| ADMIN_LOGIN | Usuário para entrar no sistema. | admin |
| ADMIN_SENHA | Senha desse usuário. Mínimo de 8 caracteres. | (crie uma) |

## 11.3 O que acontece a cada inicialização

Toda vez que o sistema liga, ele faz duas coisas antes de abrir: aplica no banco de dados as mudanças de estrutura que ainda não foram aplicadas, e cria (ou atualiza) o usuário definido no `.env`.

Por isso, para trocar a senha basta mudar `ADMIN_SENHA` no `.env` e rodar de novo `docker compose up -d`. Para criar outro usuário, mude `ADMIN_LOGIN`, `ADMIN_NOME` e `ADMIN_SENHA` e rode o mesmo comando: o usuário anterior continua existindo.

## 11.4 Backup

Rode, dentro da pasta `greenvision`:

```
./scripts/backup.sh
```

O backup é gravado na pasta `greenvision/backups/`, com a data no nome do arquivo. Guarde cópias fora do servidor. A restauração é feita com as ferramentas do próprio PostgreSQL a partir desse arquivo.

## 11.5 Atualizar o sistema

Substitua os arquivos da pasta `greenvision` pela versão nova (mantendo o `.env` e a pasta `backups`) e rode `docker compose up -d --build`. As mudanças de banco, se houver, são aplicadas sozinhas na inicialização. Faça um backup antes.
