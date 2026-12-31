#### Cabeçalho padrão ENSA Tecnologia

	Cabeçalhos de equipamentos ENSA Tecnologia
		4E

	Cabeçalhos de segmento
		0001 - Postos de combustíveis
		0002 - Módulos IoT voltado ao condomínio

	Identificador de módulo
		ZZZZZZZZZ é 09 bytes, sendo [a-zA-Z0-9]

	Tipo do módulo
		D001 - Portas i/o Raspberry PI3
		D002 - Módulo 433Mhz TCP/IP v4
		D003 - Módulo 433Mhz TCP/IP v4 OFFLINE
		D004 - Módulo Wiegand TCP/IP v4
		D005 - Módulo Wiegand TCP/IP v4 OFFLINE
		D006 - Módulo de leitura de bombas 

#### * Observação: Protocolo baseado em Json

	  Este documento segue o firmware ativo ("ENSABrewFirmware/ATMEL/ENSABrew"). Em caso de dúvida, vale o firmware.

	  - Um JSON por mensagem, com até 511 caracteres. O equipamento considera a mensagem completa no primeiro "}".
	  - Os números enviados pelo APP podem vir com ou sem aspas. Os do equipamento vêm quase sempre entre aspas.
	  - Toda resposta com código traz "code":["A1"] (comando) ou "code":["A2"] (solicitação), ou o erro.
	  - Nas respostas de CC/05 à CC/0F (exceto erros), "cmd" vem sem o zero à esquerda: "5", "A".

	  Exemplo - início do cabeçalho:

				{"header":"4E",
				 "product":"0002",
				 "type":"D002",
				 "id":"1020ABC01",
				 "typeCmd":"...",
				 "cmd":"...",...}

#### CC - Cabeçalho de comando

###### Faixa de cabeçalhos CC

| Nome                   | Tipo ("typeCmd") | Faixa ("cmd")|
|------------------------|------------------|--------------|
| Conexão                | CC   	 	    | 00      	   |
| Receitas               | CC   	 	    | 01 à 04      |
| Teclado Virtual        | CC   	 	    | 05           |
| Configurações          | CC   	 	    | 06 à 09 e 10 |
| Funções administrativas| CC   	 	    | 0A à 0F      |
| Troca do número de série| CC   	    | FF (ver "protocolo ENSABrew.md") |
 
###### Conexão
	
	00 - Subcabeçalho para confirmar a conexão:
      
	- Exemplo: do APP para o equipamento
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"CC",
			 "cmd":"00"}

	- Exemplo: do equipamento para o APP  
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"CC",
			 "cmd":"00",
			 "connection":"ack"}

###### Receitas

	01 - Subcabeçalho para CRIAR uma receita:

	*Obs: a receita vai em 3 partes, uma mensagem para cada, nesta ordem e com o mesmo "cmd" e o mesmo campo "receita". O equipamento responde cada parte com "A1"; enviar a seguinte só depois dessa resposta. A receita é salva ao chegar a parte 3. Um erro em qualquer parte descarta as anteriores: recomeçar pela parte 1.

	-Parâmetros:

		-> Número e nome da receita, em todas as partes: (nome com até 12 caracteres; na criação o número não é usado)

			"receita":[0,"nome receita"],

	-> Parte 1:

		-> Quantidade de patamares e suas temperaturas: (em °C)

			"tempPatamar":[50],

	*Obs: o número de patamares será definido de acordo com a quantidade de temperaturas que forem definidas dentro dos colchetes.

		-> Tempo dos patamares: (em minutos)

			"minPatamar":[5],

	*Obs: a quantidade de tempo dentro dos colchetes deve corresponder à quantidade de patamares definidos anteriormente.

		-> Temperatura de fervura: (em °C; acima de 100 é tratada como 100)

			"tempFervura":100,

		-> Tempo em fervura: (em minutos, no mínimo 5)

			"minFervura":60

	-> Parte 2:

		-> Quantidade e nomes das adições: (cada nome com até 12 caracteres)

			"nomeAdicao":["Nome adicao"],

	*Obs: o número de adições será definido de acordo com a quantidade de nomes que forem definidos dentro dos colchetes.

		-> Quantidade de adição: (em gramas)

			"gramasAdicao":[100],

	*Obs: a quantidade de adição dentro dos colchetes deve corresponder à quantidade de adições definidas anteriormente.

		-> Tempo de cada adição: (em minutos, de 1 até o tempo de fervura e nunca acima de 255)

			"minAdicao":[5]

	*Obs: a quantidade de tempo dentro dos colchetes deve corresponder à quantidade de adições definidas anteriormente.

	-> Parte 3:

		-> Tempo em cada Whirlpool: (em minutos)

			"minWhirlpool":[10],

	*Obs: o número de whirlpools será definido de acordo com a quantidade de tempos dentro dos colchetes. O whirlpool não tem nome.

		-> Tempo de descanso: (em minutos)

			"minDescanso":30

	- Exemplo da parte 1:

			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"CC",
			 "cmd":"01",
			 "receita":[0,"Exemplo"],
			 "tempPatamar":[75],
			 "minPatamar":[15],
			 "tempFervura":100,
			 "minFervura":10}

	- Exemplo da parte 2:

			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"CC",
			 "cmd":"01",
			 "receita":[0,"Exemplo"],
			 "nomeAdicao":["Lupulo"],
			 "gramasAdicao":[500],
			 "minAdicao":[2]}

	- Exemplo da parte 3:

			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"CC",
			 "cmd":"01",
			 "receita":[0,"Exemplo"],
			 "minWhirlpool":[20],
			 "minDescanso":15}

	- Exemplo da resposta a cada parte:

			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"CC",
			 "cmd":"01",
			 "code":["A1"]}

--------------------------------------------------------------------------

	02 - Subcabeçalho para EDITAR uma receita:

	*Obs: valem as 3 partes e as regras da criação. A diferença é o "cmd" e o número da receita (de 1 até a quantidade gravada), que escolhe qual será alterada:

			"receita":[1,"nome editado"],

	- Exemplo da parte 1:

			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"CC",
			 "cmd":"02",
			 "receita":[1,"Exemplo"],
			 "tempPatamar":[25],
			 "minPatamar":[10],
			 "tempFervura":80,
			 "minFervura":8}

	- Exemplo da parte 2:

			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"CC",
			 "cmd":"02",
			 "receita":[1,"Exemplo"],
			 "nomeAdicao":["Lupulo"],
			 "gramasAdicao":[250],
			 "minAdicao":[5]}

	- Exemplo da parte 3:

			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"CC",
			 "cmd":"02",
			 "receita":[1,"Exemplo"],
			 "minWhirlpool":[12],
			 "minDescanso":25}

--------------------------------------------------------------------------

	03 - Subcabeçalho para APAGAR uma receita:
      
		- Necessário apenas o número da receita à ser apagada: 
			
			..."receita":[1, ""]}	
     
	- Exemplo:
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"CC",
			 "cmd":"03",
			 "receita":[1,""]}

--------------------------------------------------------------------------

	04 - Subcabeçalho para BRASSAR uma receita:
      
		- Necessário apenas o número da receita à ser brassada: 
			
			..."receita":[1, ""]}
     
	- Exemplo:
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"CC",
			 "cmd":"04",
			 "receita":[1,""]}	

###### Teclado Virtual

	05 - Subcabeçalho para uso do "teclado virtual":
      
	- As teclas são definidas por seus respectivos nomes:
     
		-> UP
		-> DOWN
		-> LEFT
		-> RIGHT
		-> ENTER
		-> ESC
     
    	- Necessário apenas o nome da tecla à ser "pressionada":
        
    		..."vKey":"UP"}
     
	- Exemplo:
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"CC",
			 "cmd":"05",
			 "vKey":"UP"}

	- Exemplo de resposta: (as configurações e funções administrativas respondem do mesmo jeito)

			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"CC",
			 "cmd":"5",
			 "code":["A1"]}

###### Configurações

	06 - Subcabeçalho para configurar o máximo de patamares:
     
    	- Necessário apenas o máximo de patamares desejado (1 à 10; fora disso responde "E2"):
     
			..."maxPatamar":"10"}
     
	- Exemplo:
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"CC",
			 "cmd":"06",
			 "maxPatamar":"10"}

--------------------------------------------------------------------------

	07 - Subcabeçalho para configurar os graus por minuto (sem efeito desde 28/12/2026: responde "A1" e ignora o valor):
     
    	- Necessário apenas o grau por minuto desejado:
     
			..."grauPorMinuto":"1.5"}
     
	- Exemplo:
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"CC",
			 "cmd":"07",
			 "grauPorMinuto":"1.5"}

--------------------------------------------------------------------------

	08 - Subcabeçalho para configurar o PWM para Setpoint:
     
    	- Necessário apenas o PWM desejado, em % (10 à 100; fora disso responde "E2"):
     
			..."setPWM":"75"}
     
	- Exemplo:
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"CC",
			 "cmd":"08",
			 "setPWM":"75"}

--------------------------------------------------------------------------

	09 - Subcabeçalho para configurar Data e Hora:

	*Obs: só funciona no firmware compilado com o relógio (FUNCTIONS_CLOCK), que hoje está desligado. Sem ele o comando não tem efeito nem resposta.
     
    	- Configurar os segundos:
     
			..."segundos":"00",
     
    	- Configurar os minutos:
     
			"minutos":"30",
     
    	- Configurar as horas:
     
			"horas":"09",
     
    	- Configurar o dia da semana: 
      
    	(1-SEG)(2-TER)(3-QUA)(4-QUI)(5-SEX)(6-SAB)(7-DOM)
     
			"diaDaSemana":"2",	
     
    	- Configurar o dia do mês:
     
			"diaDoMes":"15",
     
    	- Configurar o mês:
     
			"mes":"01",
     
    	- Configurar o ano, com dois dígitos:
     
			"ano":"19"}
        
	- Exemplo:
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"CC",
			 "cmd":"09",
			 "segundos":"00",
			 "minutos":"30",
			 "horas":"09",
			 "diaDaSemana":"2",	
			 "diaDoMes":"15",
			 "mes":"01",
			 "ano":"19"}

	--------------------------------------------------------------------------

	10 - Subcabeçalho para configurar o PID:
     
    	- Configurar o status: 00 - desabilitado | 01 - habilitado
     
			..."status":"01",
     
    	- Configurar kp:
     
			"kp":"1.5",
     
    	- Configurar ki:
     
			"ki":"2.5",
     
    	- Configurar kd:
     
			"kd":"3.5",
        
	- Exemplo:
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"CC",
			 "cmd":"10",
			 "status":"01",
			 "kp":"1.5",
			 "ki":"2.5",
			 "kd":"3.5"}

###### Funções Administrativas

	0A - Subcabeçalho para limpar a EEPROM:
     
    	- Necessário apenas o comando:
       
    		..."cmd":"0A"} 
     
	- Exemplo:
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"CC",
			 "cmd":"0A"}

	0B - Subcabeçalho para alterar o tempo de envio de dados da brassagem:
     
    - Necessário apenas o tempo (em segundos) desejado:
     
			..."setTime":"1"}
       
	- Exemplo:
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"CC",
			 "cmd":"0B",
			 "setTime":"5"}

	0C - Controle dos solenóides
     
    - Necessário definir o solenóide em que será feito o controle (1 (00) ou 2 (01))
     
			..."solenoid":"00"} 

	- Necessário definir a ação - acionar (01) ou desacionar (00)
     
			..."action":"01"}      

    - Necessário definir o tempo (0 à 255; fora disso responde "E2"):
     
			..."operatingTime":"10"}

	- Necessário definir o tipo do temporizador (mili segundos (00), segundos (01) ou minutos (02)):
     
			..."timerType":"01"}

	*OBS: para acionamento sem temporização, colocar 0 em ambos campos acima

	*OBS: depois da queda do malte, só desacionar (00) é aceito; acionar responde "E14"

	- Exemplo: acionar o solenóide 1 por 10 segundos
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"CC",
			 "cmd":"0C",
			 "solenoid":"00",
			 "action":"01",
			 "operatingTime":"10",
			 "timerType":"01"}

	0D - Subcabeçalho para alterar o fator de calibração:
     
    *Obs: o fator aceito vai de 1 à 10. Fora disso, ou sem litros contados no ajuste automático, responde "E2" e mantém o atual.

    - Caso queira inserir diretamento o fator de calibração, coloque algum dado no campo "calFactor" e zera o campo realLiters":
     		
     		..."calFactor":"4.5"}
     		..."realLiters":"0.0"}

    - Caso queira que o equipamento calcule o novo fator de calibrãção à partir dos litros reais inseridos, deixe o campo "calFactor" zerado e preencha o campo "realLiters":

    		..."calFactor":"0.0"}
			..."realLiters":"5.5"}
       
	- Exemplo 1: inserindo direto o fator 
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"CC",
			 "cmd":"0D",
			 "calFactor":"4.5",
			 "realLiters":"0.0"}

	- Exemplo 2: cálculo automático do fator
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"CC",
			 "cmd":"0D",
			 "calFactor":"0.0",
			 "realLiters":"5.5"}

	0E - Subcabeçalho para configurar o envio da leitura AC:
     
    - Para desabilitar a leitura AC, colocar "0" no campo "time"
     		
     		..."time":"0"}
      
    - Para configurar um tempo e habilitar o envio nesse tempo, basta colocar um valor entre 1 e 255 (segundos) no campo "time"
      
    		..."time":"10"}

    - Exemplo:  
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"CC",
			 "cmd":"0E",
			 "time":"10"}

	0F - Subcabeçalho para configurar o envio da temperatura:
     
    - Para desabilitar o envio, colocar "0" no campo "time"
     		
     		..."time":"0"}
      
    - Para configurar um tempo e habilitar o envio nesse tempo, basta colocar um valor entre 1 e 255 (segundos) no campo "time"
      
    		..."time":"10"}
    			
    - Exemplo:  
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"CC",
			 "cmd":"0F",
			 "time":"10"}

#### FF - Cabeçalho de solicitação

###### Faixa de cabeçalhos FF

| Nome                   | Tipo ("typeCmd") | Faixa ("cmd")|
|------------------------|------------------|--------------|
| Receitas               | FF   	 	    | 01           |
| Configurações          | FF               | 02, 0D à 10  |
| Número de série        | FF               | FF           |
| Tela atual			 | FF				| 03		   |

###### Receitas

	01 - Subcabeçalho para solicitar uma receita:
      
		- Necessário apenas o número da receita à ser solicitada: 
			
			..."receita":[1, ""]}	
     
	- Exemplo:
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"FF",
			 "cmd":"01",
			 "receita":[1,""]}

	- Exemplo de resposta:

			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"FF",
			 "cmd":"01",
			 "receita":[1,"Exemplo"],
			 "tempPatamar":[75],
			 "minPatamar":[15],
			 "tempFervura":100,
			 "minFervura":10,
			 "nomeAdicao":["Lupulo"],
			 "gramasAdicao":[500],
			 "minAdicao":[2],
			 "minWhirlpool":[20],
			 "minDescanso":15,
			 "code":["A2"]}

###### Configurações

	02 - Subcabeçalho para solicitar as configurações do dispositivo:	
     
	- Exemplo de solicitação:
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"FF",
			 "cmd":"02"}
     
	- Exemplo de resposta:
      
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"FF",
			 "cmd":"02",
			 "qtdeMaxPatamar":"7",
			 "pwmSetpoint":"95",
			 "tempoEnvioBrassagem":"1",
			 "grauPorMinuto":"1.00",
			 "code":["A2"]}

	0D - Subcabeçalho para solicitar o fator de calibração:
     
	- Exemplo:
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"FF",
			 "cmd":"0D"}

	- Exemplo de resposta:

			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"FF",
			 "cmd":"0D",
			 "calFactor":"4.50",
			 "code":["A2"]}

	0E - Subcabeçalho para solicitar o tempo de envio da leitura AC:
     
	- Exemplo:
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"FF",
			 "cmd":"0E"}

	- Exemplo de resposta:

			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"FF",
			 "cmd":"0E",
			 "time":"10",
			 "code":["A2"]}

	0F - Subcabeçalho para solicitar o tempo de envio da temperatura:
     
	- Exemplo:
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"FF",
			 "cmd":"0F"}

	- Exemplo de resposta:

			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"FF",
			 "cmd":"0F",
			 "time":"10",
			 "code":["A2"]}

	10 - Subcabeçalho para solicitar a configuração do PID:
			
	- Exemplo:
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"FF",
			 "cmd":"10"}

	- Exemplo de resposta:

			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"FF",
			 "cmd":"10",
			 "status":"1",
			 "kp":"1.50",
			 "ki":"2.50",
			 "kd":"3.50",
			 "code":["A2"]}

	FF - Subcabeçalho para solicitar o número de série/Id:
     
	- Exemplo:
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"FF",
			 "cmd":"FF"}

	- Exemplo de resposta:

			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"FF",
			 "cmd":"FF",
			 "code":["A2"]}

###### Tela atual

	03 - Subcabeçalho para solicitar a tela atual:	
     
	- Exemplo:
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"FF",
			 "cmd":"03"}

	*Obs: respondida também durante a brassagem, inclusive depois da queda do malte, e não muda nada no equipamento. Serve para o APP que se reconecta saber qual confirmação está pendente ("Derrubar Malte?", "Iniciar Fervura?", "Colocar Adicao?", "Iniciar Whirpool?", "Iniciar Descanso?"). "Void" é etapa em andamento, sem pergunta. O firmware anterior a 28/12/2026 responde "E14" depois da queda do malte.

	- Exemplo de resposta: ("opcao" só vem se a tela tiver uma opção escolhida; na tela de senha vem "digitado")

			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"FF",
			 "cmd":"03",
			 "tela":"Menu Principal",
			 "opcao":"Escolhe receita",
			 "bloqueio":"0",
			 "code":["A2"]}

	*Obs: "bloqueio" diz se o aquecimento está bloqueado e por quê, com os números do evento EE/05. O firmware anterior a 28/12/2026 não envia este campo.

#### Respostas à comandos e solicitações

###### Tabela de respostas

| Código   | Descrição                                          |
|----------|----------------------------------------------------|
| A1       | Código de comando aceito e deserealização completa |
| A2       | Código de solicitação aceita                       |
| E1       | Código de entrada serial incompleta                |
| E2       | Código de entrada inválida                         |
| E3       | Código de memória insuficiente                     |
| E4       | Código de comando não suportado                    | 
| E5       | Código de "Too Deep"                               |
| E6       | Código de falha na deserealização                  |
| E7       | Código de cabeçalho desconhecido                   |
| E8       | Código de comando desconhecido                     |
| E9       | Código de solicitação desconhecida                 |
| E10      | Código de memória cheia                            |
| E11      | Código de memória vazia                            |
| E12      | Código de receita inexistente                      |
| E13      | Código de nome de receita já existente             |
| E14      | Código de brassagem: aguardar o fim para comandos  |
| E15      | Código de número de série inválido					|

	*Obs: tipo, comando ou solicitação desconhecidos são respondidos com E7, E8 ou E9, e "typeCmd" e "cmd" repetem o que foi recebido. A resposta "E15" não traz "id", "typeCmd" nem "cmd".

#### Dados enviados por serial durante brassagem

* Durante a brassagem, depois da conexão (CC/00), o equipamento envia via serial os dados da brassagem, no intervalo definido em CC/0B.
* "cmd" é "2", e não "02", o que os distingue da resposta das configurações (FF/02).
* "restante" vem em segundos; "proximo" e "tempo" vêm em "mm:ss".

-> Patamares: ("status": "1" rampa | "2" patamar; "pwm" em %; "tempo" é o que falta)

	- Exemplo:

			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"FF",
			 "cmd":"2",
			 "temp":"25.00",
			 "status":"2",
			 "pwm":"80.00",
			 "speed":"1.00",
			 "patamar":"1",
			 "tempo":"15:00",
			 "code":["A1"]}

-> Fervura/adições: ("restante" e "proximo" são o tempo até a próxima adição, "tempo" é o decorrido)

	- Exemplo:

			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"FF",
			 "cmd":"2",
			 "restante":"60",
			 "proximo":"01:00",
			 "nAdicao":"1",
			 "pwm":"80.00",
			 "tempo":"01:00",
			 "code":["A1"]}

-> Whirlpool:

	- Exemplo:

			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"FF",
			 "cmd":"2",
			 "restante":"60",
			 "proximo":"01:00",
			 "nWhirlpool":"1",
			 "tempo":"01:00",
			 "code":["A1"]}

-> Descanso:

	- Exemplo:

			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"FF",
			 "cmd":"2",
			 "restante":"60",
			 "proximo":"01:00",
			 "nDescanso":"1",
			 "tempo":"01:00",
			 "code":["A1"]}

#### EE - Cabeçalho de evento

###### Faixa de cabeçalhos EE

| Nome                   | Tipo ("typeCmd") | Faixa ("cmd")|
|------------------------|------------------|--------------|
| Keep Alive			 | EE 				| 00		   |
| Entradas digitais      | EE   	 	    | 01       	   |
| Leitura da temperatura | EE   	 	    | 02           |
| Fluxo			         | EE   	 	    | 03           |
| Leitura AC	         | EE   	 	    | 04           |
| Aquecimento bloqueado  | EE   	 	    | 05           |

###### Keep Alive

	00 - Subcabeçalho para evento de keep alive:	

	- Exemplo: 
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"EE",
			 "cmd":"00"}

	*OBS: o dado enviado será exatamente igual, tanto de APP -> equipamento quanto de equipamento -> APP

###### Entradas digitais

	01 - Subcabeçalho para evento de leitura da porta digital:	
		
	- Exemplo:
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"EE",
			 "cmd":"01",
			 "port":"02",
			 "state":"HIGH"}

	- Temos duas portas, logo "entrada - port" varia entre 01 e 02;
	- Temos dois estados, logo "estado - state" varia entre LOW e HIGH

###### Leitura da temperatura

	02 - Subcabeçalho para evento de leitura de temperatura:	
			
	- Exemplo:
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"EE",
			 "cmd":"02",
			 "temp":"25.00"}

###### Fluxo

	03 - Subcabeçalho para evento de leitura de fluxo:	

	- Exemplo:
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"EE",
			 "cmd":"03",
			 "flow":"0.00",
			 "liters":"0.00"}

###### Leitura AC

	04 - Subcabeçalho para evento de leitura AC: 0 - não presente | 1 - presente	

	- Exemplo:
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"EE",
			 "cmd":"04",
			 "ac":"1"}

###### Aquecimento bloqueado

	05 - Subcabeçalho para evento de aquecimento bloqueado: enviado uma vez a cada mudança

		-> 0: liberado (ENTER no equipamento, com o problema resolvido, ou fim da brassagem)
		-> 1: sensor de temperatura solto, em curto ou fora da faixa
		-> 2: aquecendo sem a temperatura subir
		-> 3: panela de baixo sem líquido no nível mínimo

	- Exemplo:
     
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "typeCmd":"EE",
			 "cmd":"05",
			 "bloqueio":"3"}

	*Obs: com o aquecimento bloqueado, o primeiro ENTER só libera e continua a etapa; ele não responde a pergunta da tela. O APP deve tratar um número desconhecido como bloqueado, sem motivo definido.

#### Envio das telas atuais do Hardware para o app

* À cada mudança de tela, o equipamento enviará a tela atual para o app.
	                        	        
	- Exemplo:
            
			{"header":"4E",
			 "product":"0002",
			 "type":"D002",
			 "id":"1020ABC01",
			 "tela":"Menu Principal",
			 "opcao":"Escolhe receita"}

	*Obs: "opcao", "digitado" e "status" só vêm quando a tela os usa.

#### Tabela de descrição e especificação das telas

| Tela                    | Descrição 										             |
|-------------------------|--------------------------------------------------------------|
| Stand by                | Tela de apresentação, descanso						         |
| Menu Principal          | Escolher receita, criar receita, Adicionar água, Configuração|
| Menu receitas           | Receitas presentes na controladora              		     |
| Menu da receita         | Brassar, editar ou apagar a receita selecionada				 | 
| Criar receita           | Parâmetros de criação de uma nova receita					 |
| Editar receitas         | Parâmetros de edição de uma receita	existente				 |
| Configurar data e hora  | Configurar os parâmetros de data e hora do dispositivo		 |
| Iniciar Descanso?       | Fim da fervura em receita sem whirlpool: espera ENTER         |
| Adicionar água          | Adição de água automática, seleção da quantidade em litros	 |
  

#### Tabelas de máximos, mínimos e defaults dos parâmetros

* São os limites conferidos nas receitas que vêm do APP. O equipamento guarda até 5 receitas.

| Patamares     | Máximo | Mínimo | Default |
|---------------|--------|--------|---------|
| Quantidade    |   10   |    1   |    2    |
| Tempo (min)   |  300   |    1   |    5    |
| Temperatura   |  100   |    1   |   25    |

| Fervura       | Máximo | Mínimo | Default |
|---------------|--------|--------|---------|
| Temperatura   |  200   |   25   |   100   |
| Tempo (min)   |  500   |    5   |    60   |

| Adições       | Máximo | Mínimo | Default |
|---------------|--------|--------|---------|
| Total         |    5   |    0   |     1   |
| Quantidade(g) |  500   |    1   |    10   |
| Tempo (min)   | o da fervura, até 255 |    1   |    15   |

| Whirlpool     | Máximo | Mínimo | Default |
|---------------|--------|--------|---------|
| Total         |    2   |    0   |     2   |
| Tempo (min)   |   60   |    0   |    10   |

| Descanso      | Máximo | Mínimo | Default |
|---------------|--------|--------|---------|
| Total         |    1   |    0   |     1   |
| Tempo (min)   |   60   |    0   |    10   |



