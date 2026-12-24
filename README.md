# ENSABrew-100A

## PT-BR

Projeto ENSA Tecnologia para controle de brassagem e producao, com firmware ATMEL/Arduino, protocolo serial e logger Node.js.

### Visao geral

O repositorio reune firmware, bibliotecas, protocolo, projeto mecanico, PCB e logger operacional para o equipamento ENSABrew-100A.

### Estrutura

| Caminho | Descricao |
| --- | --- |
| `ENSABrewFirmware/` | Firmware principal e variantes historicas |
| `ENSABrewLibraries/` | Bibliotecas compartilhadas |
| `LoggerBuffaloBrew/` | Logger operacional Node.js |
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
- O logger Node.js passou a lidar com framings por linha e limite de buffer, reduzindo erros de leitura parcial.
- As rotinas de display e relogio reduziram copias desnecessarias de `String` nos caminhos mais usados.
- A arvore `ENSABrewBuffaloBeer/` segue documentada como legado, para evitar manutencao dupla.

### Protecoes de aquecimento e enchimento

- O SSR so pode ficar ligado na brassagem, na fervura e na espera da adicao de lupulo. Em qualquer outra tela (fim, avanco com DIREITA, menus, espera) ele e desligado, assim como o rele de agua fora da tela de enchimento.
- Sensor solto, em curto ou fora de 0 a 110 C por 2 s: o aquecimento desliga, o tempo da etapa para e a tela mostra `Falha no SENSOR`. Aquecendo 10 min sem subir 2 C (abaixo de 95 C), mostra `Temp. NAO SOBE`. ENTER continua a etapa (com o sensor respondendo) e ESC aborta.
- Enchimento: a agua fecha apos 15 s sem pulso do sensor de fluxo (`SEM FLUXO!`) ou ao passar do tempo do volume pedido a 2 L/min (`Tempo ESGOTADO!`). ENTER continua e ESC sai. Na calibracao, volta ao menu sem alterar o fator.
- Com brassagem em andamento ou agua aberta, comandos do APP que mudariam a etapa, a receita ou o controle do aquecimento sao recusados com `E14`. Conexao, tecla virtual, solenoides, fator de calibracao e tempos de envio continuam aceitos ate a queda do malte; depois dela, so a tecla virtual, como antes.
- O PID, quando habilitado, atua so na brassagem, com o alvo do patamar atual e os ganhos da configuracao. A sintonia ainda precisa de ensaio com a panela.
- Os limites estao em `ENSABrew.ino` ("Limites de seguranca") e ainda precisam ser confirmados em bancada. As protecoes nao substituem um termostato fisico de seguranca.

### Ajustes adicionais que ainda valem

- Reduzir o uso de `String` nas rotinas de receita e nas comparacoes de nome ainda espalhadas pelo firmware.
- Reduzir o uso restante de `String` nas telas de configuracao, edicao de receita e mensagens dinamicas do display.
- Tratar explicitamente pacote incompleto, pacote excedido e erro de autenticacao, sem depender de comportamento implcito do loop.
- Separar melhor codigo do projeto e dependencias vendorizadas, para facilitar manutencao e auditoria.
- Manter o contrato do protocolo centralizado no arquivo `Protocol/protocolo ENSABrew.md`.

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
| `ENSABrewLibraries/` | Shared libraries |
| `LoggerBuffaloBrew/` | Node.js operational logger |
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
- The Node.js logger now handles line-based framing and a bounded buffer to reduce partial-read errors.
- Display and clock routines now avoid unnecessary `String` copies in the most-used paths.
- The `ENSABrewBuffaloBeer/` tree remains documented as legacy to avoid maintaining two active code paths.

### Heating and filling protections

- The SSR may only be on during mashing, boiling and the hop-addition wait. On any other screen (end, skip with RIGHT, menus, standby) it is turned off, and so is the water relay outside the filling screen.
- Sensor open, shorted or outside 0 to 110 C for 2 s: heating turns off, the step timer pauses and the screen shows `Falha no SENSOR`. Heating for 10 min without rising 2 C (below 95 C) shows `Temp. NAO SOBE`. ENTER resumes the step (once the sensor responds) and ESC aborts.
- Filling: the water closes after 15 s without a flow-sensor pulse (`SEM FLUXO!`) or past the time needed for the requested volume at 2 L/min (`Tempo ESGOTADO!`). ENTER resumes and ESC leaves. During calibration it returns to the menu without changing the factor.
- While brewing or with the water open, APP commands that would change the step, the recipe or the heating control are refused with `E14`. Connection, virtual key, solenoids, calibration factor and send intervals are still accepted until the malt drop; after it, only the virtual key, as before.
- When enabled, the PID acts only while mashing, using the current step target and the configured gains. Tuning still needs a test with the kettle.
- The limits are in `ENSABrew.ino` ("Limites de seguranca") and still need bench confirmation. These protections do not replace a physical safety thermostat.

### Additional code improvements worth doing

- Reduce `String` usage in recipe routines and in the remaining name comparison helpers in the firmware.
- Reduce the remaining `String` usage in configuration screens, recipe editing and dynamic display messages.
- Handle incomplete packets, oversized packets and authentication failures explicitly instead of relying on loop behavior.
- Separate project code from vendored dependencies more clearly to simplify maintenance and auditability.
- Keep the protocol contract centralized in `Protocol/protocolo ENSABrew.md`.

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

