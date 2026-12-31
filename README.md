# ENSABrew-100A

## PT-BR

Projeto ENSA Tecnologia para controle de brassagem e producao, com firmware ATMEL/Arduino, protocolo serial e logger Node.js.

### Visao geral

O repositorio reune firmware, bibliotecas, protocolo, projeto mecanico, PCB e logger operacional para o equipamento ENSABrew-100A.

### Estrutura

| Caminho | Descricao |
| --- | --- |
| `ENSABrewFirmware/` | Firmware principal e variantes historicas |
| `LoggerBuffaloBrew/` | Logger operacional Node.js |
| `ENSABrewApp/` | Aplicativo Android: acompanhar a brassagem, receitas e ajustes por Bluetooth ([README](ENSABrewApp/README.md)) |
| `ENSABrewPCB/` | Arquivos de PCB |
| `ENSABrewMechanicalProject/` | Projeto mecanico |
| `Protocol/` e `ENSABrewProtocol/` | Documentacao de protocolo |

### Diretriz de manutencao

`ENSABrew/` e a base ativa de manutencao. `ENSABrewBuffaloBeer/` deve ser tratada como arvore legada/historica, mantida apenas para referencia e comparacao. Novas mudancas devem entrar em `ENSABrew/`, salvo necessidade explicita de suporte a essa variante antiga.

### Estado atual

- A recepcao serial foi corrigida para nao deixar interrupcoes desligadas ao final de um ciclo incompleto de leitura.
- O caminho principal de JSON foi reduzido para `StaticJsonDocument` em vez de `DynamicJsonDocument` nos fluxos mais importantes de serial, APP e resposta remota.
- As chaves de autenticacao e identificadores sensiveis foram movidos para configuracao persistida em EEPROM, com valores de bootstrap definidos no firmware.
- O protocolo serial agora documenta o tamanho maximo do pacote (`DATA_UTIL_SERIAL = 512`) e os campos principais esperados.
- O logger Node.js registra as etapas enviadas em JSON pelo firmware atual (patamares, fervura, whirlpool e descanso) e as linhas com `|` da variante BuffaloBeer. Cada conexao tem o seu arquivo; numa reconexao, ENTER continua no arquivo anterior. Pacote invalido e avisado na tela.
- Formato do log do firmware atual: `RAMPA` ou `SETPOINT`, numero do patamar, temperatura, potencia (%), velocidade de aquecimento e tempo restante; `FERVURA`, numero da adicao, tempo para a proxima, potencia (%) e tempo decorrido desde a anterior; `WHIRLPOOL` ou `DESCANSO`, numero, tempo para o proximo e tempo decorrido desde o anterior. Nome da receita, temperatura do setpoint e temperatura na fervura nao sao enviados pelo firmware.
- Placas com o firmware anterior aos campos de senha na EEPROM sao reconhecidas: numero de serie, senhas e demais ajustes continuam valendo depois da atualizacao.
- As rotinas de display e relogio reduziram copias desnecessarias de `String` nos caminhos mais usados.
- A arvore `ENSABrewBuffaloBeer/` segue documentada como legado, para evitar manutencao dupla.

### Protecoes de aquecimento e enchimento

- O SSR so pode ficar ligado na brassagem, na fervura e na espera da adicao de lupulo. Em qualquer outra tela (fim, avanco com DIREITA, menus, espera) ele e desligado, assim como o rele de agua fora da tela de enchimento.
- Sensor solto, em curto ou fora de 0 a 110 C por 2 s: o aquecimento desliga, o tempo da etapa para e a tela mostra `Falha no SENSOR`. Aquecendo 10 min sem subir 2 C (abaixo de 95 C), mostra `Temp. NAO SOBE`. ENTER continua a etapa (com o sensor respondendo) e ESC aborta.
- O APP recebe o motivo do bloqueio (evento `EE`/`05`: sensor, temperatura que nao sobe ou panela vazia) e a pergunta `Iniciar Descanso?`, que antes so apareciam no visor. Religar continua sendo so com o problema resolvido e ENTER. APP antigo ignora as mensagens novas.
- Potencia perto do alvo: do segundo patamar em diante, a 3 C do alvo a potencia cai para a do menu `PWM do Setpoint` (95% de fabrica) por ate 180 s; se o alvo nao chegar nesse tempo, volta a 100%. A contagem recomeca em cada patamar e depois de um bloqueio. Antes ela durava 0,18 s e o ajuste quase nao tinha efeito. No prazo de `Temp. NAO SOBE`, cada segundo com potencia reduzida conta so a parte dela (a 10%, 180 s valem 18 s): panela lenta nao da alarme falso e a falha continua aparecendo em 10 min com os 95% de fabrica, ou em ate 13 min com a potencia minima. Com o PID ligado, quem define a potencia e ele. Conferido em simulacao; falta conferir numa brassagem. A `ENSABrewBuffaloBeer/` nao usa esse controle (la o rele segue a histerese) e nao mudou.
- Enchimento: a agua fecha apos 15 s sem pulso do sensor de fluxo (`SEM FLUXO!`) ou ao passar do tempo do volume pedido a 2 L/min (`Tempo ESGOTADO!`). ENTER continua e ESC sai. Na calibracao, volta ao menu sem alterar o fator.
- Com brassagem em andamento ou agua aberta, comandos do APP que mudariam a etapa, a receita ou o controle do aquecimento sao recusados com `E14`. Conexao, tecla virtual, solenoides, fator de calibracao e tempos de envio continuam aceitos ate a queda do malte; depois dela, so a tecla virtual, fechar um solenoide (abrir continua recusado) e a consulta da tela atual (`FF`/`03`), que nao muda nada e diz ao APP que se reconecta qual confirmacao esta pendente.
- O PID, quando habilitado, atua so na brassagem, com o alvo do patamar atual e os ganhos da configuracao. A sintonia ainda precisa de ensaio com a panela.
- O teclado, a serial e a EEPROM nao param mais o TIMER3: a potencia media no SSR passa a ser a pedida, tambem abaixo de 100%.
- Watchdog de 8 s: se o laco principal travar, o controlador reinicia com as saidas desligadas e volta para a espera. A brassagem pode ser continuada pela receita. Vale tambem para a `ENSABrewBuffaloBeer/`.
- A media do sensor usa de fato a quantidade de amostras do menu `Media do Sensor`. Com 15 amostras a leitura leva cerca de 7 s para acompanhar uma mudanca brusca.
- `ENSABrewBuffaloBeer/` (legado) recebeu as mesmas protecoes de sensor e de enchimento. Nela o mesmo rele aciona o aquecimento e a agua, e so fica ligado na brassagem ou na tela de enchimento.
- Nivel: sensor 1 = minimo da panela de baixo, a que tem a resistencia; sensor 2 = maximo da panela de cima, a que a bomba enche. Contato fechado com liquido. Sem liquido no minimo por 2 s, a resistencia desliga, o tempo da etapa para e a tela mostra `Panela VAZIA!`; ENTER continua quando o liquido voltar e ESC aborta.
- No maximo, a bomba (rele) desliga em cerca de 0,1 s e a tela mostra `Panela CHEIA!`; com a panela cheia ela nem liga. ENTER continua quando o nivel baixar.
- Opcao `Aquecer Vazia` (Configuracoes, com a senha master): `Nao` e o padrao, inclusive nas placas ja gravadas; `Sim` permite aquecer com a panela de baixo vazia. **Equipamento sem o sensor 1 ligado nao aquece enquanto a opcao estiver em `Nao`.**
- Cabo solto le "sem liquido" (resistor para o GND na placa). No minimo isso e seguro: bloqueia o aquecimento. No maximo nao: a bomba so para pelo volume pedido, pela falta de fluxo ou pelo tempo. Na `ENSABrewBuffaloBeer/` o rele da resistencia tambem controla a agua, sem a opcao "Aquecer Vazia": sem liquido no minimo por 2 s nao aquece (`Panela VAZIA!`), e encher continua permitido; no maximo a agua fecha (`Panela CHEIA!`). O sensor 1 tem de estar ligado, ou ela nao aquece.
- Opcao `Limite de Litros` (Configuracoes, ultima linha, com a senha master): maximo que a tela de enchimento aceita. Ajustar na instalacao ao que cabe na panela de cima (47, 60 ou 100 L, conforme o modelo). Sem ajuste, inclusive nas placas ja gravadas, vale 47 L. O limite e por enchimento: dois seguidos somam, e ai quem protege e o sensor 2.
- `ENSABrewFirmware/ESP/ezbrewENSAOLED/` e so um prototipo de tela (ESP8266): nao ha esquema com a pinagem dele, e aquecedor, rele, solenoides e LEDs estavam todos no mesmo pino D8, em que piscar um LED ligava o aquecedor. Essas saidas ficaram sem pino (`PINO_INDEFINIDO`) e nada e acionado ate existir um esquema. Nao usar para controlar o equipamento.
- Os limites estao em `ENSABrew.ino` ("Limites de seguranca") e ainda precisam ser confirmados em bancada. As protecoes nao substituem um termostato fisico de seguranca.

### Agua, fervura e receitas pelo APP

- Espera da adicao de lupulo sem ninguem para confirmar: o aquecimento desliga quando termina o tempo de fervura da propria receita. As adicoes pendentes continuam sendo pedidas, uma a uma, com o aquecimento desligado.
- Alvo da fervura acima de 100 C, aceito pelo protocolo ate 200 C, e tratado como 100 C: a agua nao passa disso e o tempo da fervura nunca comecava. A receita gravada nao muda. Se mesmo assim o alvo nao for atingido (altitude, folga do sensor), o tempo comeca sozinho apos 10 min acima de 95 C sem subir 2 C, como se ENTER fosse apertado.
- Patamar de mosto de 95 a 100 C que a agua nao alcanca: apos 10 min acima de 95 C sem subir 2 C, a temperatura atingida passa a ser o alvo daquele patamar, so nesta brassagem. O tempo do patamar e cumprido inteiro e a resistencia desliga no alvo, como nos demais. Antes o patamar nao terminava. Vale tambem para a `ENSABrewBuffaloBeer/`. Receita antiga gravada com patamar acima de 100 C e lida como 100 C.
- Descanso pedido pelo APP em receita criada no painel sem descanso agora e feito. Receita sem descanso informa `minDescanso` 0.
- O ajuste manual de tempo de uma etapa nao passa mais para a etapa seguinte nem para a fervura, e etapas longas (acima de 546 min) nao terminam antes da hora.
- Falta de energia da rede: so e avisada quando a entrada `AC` fica 50 ms sem nenhum pulso. O detector da placa da um pulso por ciclo, 2 a 3 nesse tempo, e a contagem antiga dava aviso falso.
- Cada enchimento conta os litros a partir do zero. A calibracao automatica usava a razao invertida: **quem calibrou pelo `Auto Ajuste` precisa calibrar de novo**. Fator fora de 1 a 10 e recusado e o atual e mantido.
- `ENSABrewBuffaloBeer/`: os dois pontos acima, enchimento a partir do zero e calibracao, so foram corrigidos em 31/12/2026. **Quem calibrou nela pelo `Auto Ajuste` precisa calibrar de novo.**
- Durante a espera da adicao de lupulo o tempo da fervura conta uma vez por segundo (antes contava em dobro), e uma adicao que vence durante a espera e pedida em seguida.
- Na retomada com todos os patamares concluidos, o equipamento vai para a pergunta da fervura. Recusar a retomada, ou iniciar de novo pelo APP, comeca do primeiro patamar; antes, uma segunda queda de energia podia pular patamares. Voltar da fervura com ESQUERDA usa os alvos da propria receita, tambem quando ela foi iniciada pelo APP.
- Receitas pelo APP: criar, editar, apagar e brassar atuam na receita pedida, e a parte 1 (`tempPatamar`) sempre inicia uma nova recepcao. Partes fora de ordem ou valores fora dos limites do menu respondem `E2`; indice inexistente, zero ou ausente responde `E12`.
- `maxPatamar`, `setPWM` e fator de calibracao fora da faixa respondem `E2` e mantem o valor atual.
- `Grau por Minuto` saiu dos menus de configuracao: nenhum controle usava esse valor, e as linhas seguintes subiram uma posicao. O comando `07` do APP antigo continua aceito com `A1`, mas nao grava nada nem muda a tela. A leitura das configuracoes ainda traz `grauPorMinuto`, e nenhum dado da EEPROM mudou de posicao. Vale para a pasta `ENSABrew`; conferido em simulacao, nao na placa.
- Pacotes de 256 a 511 bytes agora sao recebidos inteiros. A parte 1 com ate 10 patamares, o maximo do protocolo, cabe na memoria reservada para o JSON.
- Pacote JSON ilegivel responde o codigo de erro previsto no protocolo (`E1` a `E6`); antes era descartado sem resposta.
- Solenoides pelo APP: `operatingTime` vai de 0 a 255 e `timerType` de 0 a 2; fora disso, ou com solenoide ou acao inexistente, responde `E2` e nada liga. Antes, 256 virava 0 e a valvula ficava aberta sem prazo. Com `operatingTime` 0 ela continua abrindo sem prazo, ate a ordem de fechar ou a perda do APP.
- Perda do APP: depois de 60 s sem receber nada, o equipamento envia o keep alive (`EE`/`00`); se nada chegar em mais 10 s, fecha as duas solenoides. Qualquer pacote JSON recebido com `header` `4E` e `product` `0002` conta como sinal de vida; os dados que o equipamento envia nao contam. Um APP que abre a valvula e nao responde ao keep alive tera a valvula fechada em 70 s. A receita, o enchimento local e o envio de dados nao mudam.

### Ajustes adicionais que ainda valem

- Reduzir o uso de `String` nas rotinas de receita e nas comparacoes de nome ainda espalhadas pelo firmware.
- Reduzir o uso restante de `String` nas telas de configuracao, edicao de receita e mensagens dinamicas do display.
- Tratar explicitamente pacote incompleto, pacote excedido e erro de autenticacao, sem depender de comportamento implcito do loop.
- Separar melhor codigo do projeto e dependencias vendorizadas, para facilitar manutencao e auditoria.
- Manter o contrato do protocolo centralizado no arquivo `Protocol/protocolo ENSABrew.md`. Os comandos, com exemplos conferidos contra o firmware, estao em `Protocol/protocolo EZBREW.md`.

### Observacao

Os pontos acima foram inferidos por leitura estatica do codigo e da documentacao, nao por teste em hardware.

### Licenca

Consulte `LICENSE`.

---

## English

ENSA Tecnologia project for brewing/production control, with ATMEL/Arduino firmware, serial protocol and Node.js logger.

### Overview

This repository gathers firmware, libraries, protocol, mechanical project, PCB and the operational logger for the ENSABrew-100A equipment.

### Structure

| Path | Description |
| --- | --- |
| `ENSABrewFirmware/` | Main firmware and historical variants |
| `LoggerBuffaloBrew/` | Node.js operational logger |
| `ENSABrewApp/` | Android app: follow the brew, recipes and settings over Bluetooth ([README](ENSABrewApp/README.md)) |
| `ENSABrewPCB/` | PCB files |
| `ENSABrewMechanicalProject/` | Mechanical project |
| `Protocol/` and `ENSABrewProtocol/` | Protocol documentation |

### Maintenance direction

`ENSABrew/` is the active maintenance base. `ENSABrewBuffaloBeer/` should be treated as a legacy/historical tree, kept only for reference and comparison. New changes should land in `ENSABrew/` unless there is an explicit need to support that older variant.

### Current state

- Serial reception has been corrected so it no longer leaves interrupts disabled after an incomplete read cycle.
- The main JSON path has been reduced to `StaticJsonDocument` instead of `DynamicJsonDocument` in the main serial, APP and remote-reply flows.
- Authentication keys and sensitive identifiers were moved into persisted EEPROM-backed configuration, with firmware bootstrap defaults.
- The serial protocol now documents the maximum packet size (`DATA_UTIL_SERIAL = 512`) and the main expected fields.
- The Node.js logger records the steps sent as JSON by the current firmware (mash steps, boil, whirlpool and rest) and the `|` lines of the BuffaloBeer variant. Each connection has its own file; on a reconnection, ENTER keeps the previous file. Invalid packets are reported on screen.
- Log format for the current firmware: `RAMPA` or `SETPOINT`, step number, temperature, power (%), heating speed and remaining time; `FERVURA`, addition number, time to the next one, power (%) and time elapsed since the previous one; `WHIRLPOOL` or `DESCANSO`, number, time to the next one and time elapsed since the previous one. The recipe name, setpoint temperature and boil temperature are not sent by the firmware.
- Boards running the firmware from before the EEPROM password fields are recognized: serial number, passwords and other settings remain valid after the update.
- Display and clock routines now avoid unnecessary `String` copies in the most-used paths.
- The `ENSABrewBuffaloBeer/` tree remains documented as legacy to avoid maintaining two active code paths.

### Heating and filling protections

- The SSR may only be on during mashing, boiling and the hop-addition wait. On any other screen (end, skip with RIGHT, menus, standby) it is turned off, and so is the water relay outside the filling screen.
- Sensor open, shorted or outside 0 to 110 C for 2 s: heating turns off, the step timer pauses and the screen shows `Falha no SENSOR`. Heating for 10 min without rising 2 C (below 95 C) shows `Temp. NAO SOBE`. ENTER resumes the step (once the sensor responds) and ESC aborts.
- The APP receives the reason of the block (event `EE`/`05`: sensor, temperature that does not rise or empty kettle) and the `Iniciar Descanso?` (start the rest) question, which used to appear only on the display. Heating again still takes the problem solved and ENTER. An old APP ignores the new messages.
- Power close to the target: from the second mash step on, 3 C below the target the power goes down to the one of the `PWM do Setpoint` menu (95% from the factory) for up to 180 s; if the target is not reached by then, it goes back to 100%. The count starts again at each step and after a block. It used to last 0.18 s, so the setting had almost no effect. For the `Temp. NAO SOBE` limit, each second at reduced power counts only for its share (at 10%, 180 s count as 18 s): a slow kettle gives no false alarm, and a failure still shows up in 10 min with the factory 95%, or within 13 min at the lowest power. With the PID on, the PID sets the power. Checked in simulation; still to be checked in a real brew. `ENSABrewBuffaloBeer/` does not use this control (there the relay follows the hysteresis) and did not change.
- Filling: the water closes after 15 s without a flow-sensor pulse (`SEM FLUXO!`) or past the time needed for the requested volume at 2 L/min (`Tempo ESGOTADO!`). ENTER resumes and ESC leaves. During calibration it returns to the menu without changing the factor.
- While brewing or with the water open, APP commands that would change the step, the recipe or the heating control are refused with `E14`. Connection, virtual key, solenoids, calibration factor and send intervals are still accepted until the malt drop; after it, only the virtual key, closing a solenoid (opening is still refused) and the current screen query (`FF`/`03`), which changes nothing and tells an APP that reconnects which confirmation is pending.
- When enabled, the PID acts only while mashing, using the current step target and the configured gains. Tuning still needs a test with the kettle.
- The keypad, serial port and EEPROM no longer stop TIMER3: the average SSR power is now the requested one, also below 100%.
- 8 s watchdog: if the main loop hangs, the controller restarts with the outputs off and returns to standby. The brew can be resumed from the recipe. The same applies to `ENSABrewBuffaloBeer/`.
- The sensor average now really uses the number of samples from the `Media do Sensor` menu. With 15 samples the reading takes about 7 s to follow a sudden change.
- `ENSABrewBuffaloBeer/` (legacy) received the same sensor and filling protections. There, one relay drives both heating and water, and it may only be on while mashing or on the filling screen.
- Level: sensor 1 = minimum of the lower kettle, the one with the heater; sensor 2 = maximum of the upper kettle, the one the pump fills. Contact closed with liquid. With no liquid at the minimum for 2 s, the heater turns off, the step timer pauses and the screen shows `Panela VAZIA!` (empty); ENTER resumes once the liquid is back and ESC aborts.
- At the maximum, the pump (relay) turns off in about 0.1 s and the screen shows `Panela CHEIA!` (full); with the kettle full it does not even start. ENTER resumes once the level drops.
- `Aquecer Vazia` (heat when empty) option, settings menu, master password: `Nao` (no) is the default, also on boards already programmed; `Sim` (yes) allows heating with the lower kettle empty. **A unit without sensor 1 connected does not heat while the option is `Nao`.**
- A loose cable reads "no liquid" (resistor to GND on the board). At the minimum this is safe: it blocks heating. At the maximum it is not: the pump only stops by the requested volume, by missing flow or by time. In `ENSABrewBuffaloBeer/` the heater relay also controls the water, and there is no "Aquecer Vazia" option: with no liquid at the minimum for 2 s it does not heat (`Panela VAZIA!`), and filling is still allowed; at the maximum the water closes (`Panela CHEIA!`). Sensor 1 must be connected, or it does not heat.
- `Limite de Litros` (litre limit) option, last line of the settings menu, master password: the most the filling screen accepts. Set it on installation to what the upper kettle holds (47, 60 or 100 L, depending on the model). Until it is set, also on boards already programmed, it is 47 L. The limit is per filling: two in a row add up, and then sensor 2 is what protects.
- `ENSABrewFirmware/ESP/ezbrewENSAOLED/` is only a display prototype (ESP8266): no schematic defines its pinout, and heater, relay, solenoids and LEDs were all on the same D8 pin, where blinking an LED turned the heater on. These outputs now have no pin (`PINO_INDEFINIDO`) and nothing is driven until a schematic exists. Do not use it to control the equipment.
- The limits are in `ENSABrew.ino` ("Limites de seguranca") and still need bench confirmation. These protections do not replace a physical safety thermostat.

### Water, boil and APP recipes

- Hop-addition wait with nobody to confirm it: heating turns off when the boil time of the recipe itself ends. Pending additions are still requested, one by one, with the heating off.
- A boil target above 100 C, accepted by the protocol up to 200 C, is handled as 100 C: water does not go past it and the boil timer never started. The stored recipe does not change. If the target is still not reached (altitude, sensor offset), the timer starts by itself after 10 min above 95 C without rising 2 C, as if ENTER had been pressed.
- Mash step from 95 to 100 C that the water does not reach: after 10 min above 95 C without rising 2 C, the temperature reached becomes the target of that step, for this brew only. The step time is served in full and the heater turns off at the target, as in the others. The step used to never end. The same applies to `ENSABrewBuffaloBeer/`. An old stored recipe with a step above 100 C is read as 100 C.
- A rest asked by the APP on a recipe made on the panel without one is now done. A recipe without a rest reports `minDescanso` 0.
- The manual time adjustment of one step no longer carries over to the next step or to the boil, and long steps (above 546 min) no longer end early.
- Mains failure: only reported when the `AC` input has no pulse at all for 50 ms. The board detector gives one pulse per cycle, 2 to 3 in that time, and the old count gave false warnings.
- Each filling counts liters from zero. Automatic calibration used the inverted ratio: **units calibrated with `Auto Ajuste` must be calibrated again**. A factor outside 1 to 10 is refused and the current one is kept.
- `ENSABrewBuffaloBeer/`: both points above, filling from zero and calibration, were only fixed on 2026-12-31. **Units calibrated there with `Auto Ajuste` must be calibrated again.**
- While waiting for a hop addition the boil timer counts once per second (it used to count twice), and an addition that falls due during the wait is requested right after.
- When resuming with every mash step already done, the controller goes to the boil prompt. Declining to resume, or starting again from the APP, begins at the first step; a second power failure used to be able to skip steps. Going back from the boil with LEFT uses the targets of the recipe itself, also when it was started from the APP.
- APP recipes: create, edit, delete and brew act on the requested recipe, and part 1 (`tempPatamar`) always starts a new transfer. Parts out of order or values outside the menu limits answer `E2`; an unknown, zero or missing index answers `E12`.
- `maxPatamar`, `setPWM` and calibration factor out of range answer `E2` and keep the current value.
- `Grau por Minuto` (degrees per minute) left the settings menus: no control used that value, and the lines below it moved up one position. Command `07` from the old APP is still accepted with `A1`, but stores nothing and does not change the screen. Reading the settings still returns `grauPorMinuto`, and no EEPROM data changed position. Applies to the `ENSABrew` folder; checked in simulation, not on the board.
- Packets from 256 to 511 bytes are now received whole. Part 1 with up to 10 mash steps, the protocol maximum, fits the memory reserved for the JSON.
- An unreadable JSON packet answers the error code defined in the protocol (`E1` to `E6`); it used to be dropped without a reply.
- Solenoids from the APP: `operatingTime` goes from 0 to 255 and `timerType` from 0 to 2; outside that, or with an unknown solenoid or action, it answers `E2` and nothing turns on. 256 used to become 0 and leave the valve open with no time limit. With `operatingTime` 0 it still opens with no time limit, until told to close or the APP is lost.
- APP lost: after 60 s with nothing received, the equipment sends the keep alive (`EE`/`00`); if nothing arrives in 10 more seconds, it closes both solenoids. Any JSON packet received with `header` `4E` and `product` `0002` counts as a sign of life; data sent by the equipment does not. An APP that opens the valve and does not answer the keep alive will have it closed after 70 s. The recipe, local filling and data sending do not change.

### Additional code improvements worth doing

- Reduce `String` usage in recipe routines and in the remaining name comparison helpers in the firmware.
- Reduce the remaining `String` usage in configuration screens, recipe editing and dynamic display messages.
- Handle incomplete packets, oversized packets and authentication failures explicitly instead of relying on loop behavior.
- Separate project code from vendored dependencies more clearly to simplify maintenance and auditability.
- Keep the protocol contract centralized in `Protocol/protocolo ENSABrew.md`. The commands, with examples checked against the firmware, are in `Protocol/protocolo EZBREW.md` (Portuguese).

### Note

The points above were inferred from static code and documentation review, not from hardware testing.

### License

See `LICENSE`.

### Auditoria / Audit
#### PT-BR
- O firmware ja melhorou bastante, mas ainda vale reduzir String restante nas telas, entradas e mensagens dinamicas.
- O contrato do protocolo serial precisa permanecer centralizado e coerente com o logger e o firmware ativo.
- Configuracoes persistidas, limites de buffer e estados legados devem continuar documentados em um unico lugar.
- A prioridade pratica agora e fechar o que ainda gera churn de heap e manter o caminho critico previsivel.
#### EN
- The firmware has improved a lot, but it is still worth reducing the remaining String usage in screens, inputs and dynamic messages.
- The serial protocol contract must stay centralized and aligned with the logger and the active firmware.
- Persisted configuration, buffer limits and legacy states should continue to be documented in one place.
- The practical priority now is to close the remaining heap churn and keep the critical path predictable.

