# Cabine — app de apontamento de operações (validação)

App para tablet Android preso na cabine do trator. O operador escolhe a máquina e a operação. A partir daí:

- **Quadra:** o app reconhece a quadra pelo GPS.
- **Horas:** separa o tempo em trabalhando, manobra, deslocamento e paradas.
- **Paradas:** pergunta o motivo quando o trator fica parado mais de 2 minutos.
- **Ocorrências:** registra a ocorrência com foto e coordenada.
- **Lançamento:** ao finalizar, lança as horas em cada quadra.

O app funciona sem internet e envia tudo para uma planilha Google quando houver sinal.

## Instalar no tablet Samsung

1. Abra o endereço do app no **Chrome** do tablet.
2. Toque no menu **⋮** e depois em **Instalar app** (ou **Adicionar à tela inicial**).
3. Abra pelo ícone **Cabine**. Ele abre em tela cheia, deitado.
4. Na primeira vez, **permita a localização** (de preferência "Precisa"). A câmera e o microfone são pedidos na primeira foto e no primeiro comando de voz.
5. Com internet, abra o app uma vez. Depois disso ele funciona offline.

Recomendações para a cabine:

- **Tela ligada:** deixe o app aberto e na frente durante a operação. Ele mantém a tela acesa sozinho. Se o tablet bloquear ou outro app ficar na frente, o Android pode pausar o GPS.
- **Energia:** use um carregador veicular. Em **Configurações › Bateria**, tire o Chrome da economia de energia.
- **Modo de localização:** em **Configurações › Localização**, ative **Melhorar precisão**.

## Uso

1. **Início do turno:** digite o nome do operador (fica salvo), escolha a **máquina** e a **operação** e toque em **Iniciar operação**.
2. **Durante a operação**, o app mostra a quadra atual, o estado (Trabalhando, Manobra, Deslocamento, Parado ou Sem GPS) e as horas.
   - **Pausar:** escolha o motivo. O tempo conta como parada até tocar em **Retomar**.
   - **Parada automática:** se o trator ficar parado por mais de 2 minutos, aparece "Por que parou?".
   - **Ocorrência:** escolha o tipo e, se quiser, tire uma foto e escreva uma observação. A ocorrência fica marcada no mapa.
   - **Falar:** comandos de voz como "parada abastecimento", "pausa refeição", "retomar", "ocorrência greening", "carreta cheia" e "finalizar". O comando de voz precisa de internet no Android.
   - **Carreta cheia (+1 carga):** só aparece no carregamento de colheita.
3. **Finalizar:** confira o resumo, marque as quadras que devem receber o lançamento e toque em **Lançar e encerrar**. Uma quadra desmarcada, por onde o trator só passou, conta como deslocamento.

Se o app for fechado no meio da operação, ela continua de onde parou ao reabrir. O tempo em que o app ficou fechado aparece como "Sem registro".

## Ajustes

- **Endereço do script da planilha:** veja a seção abaixo. Sem ele, os dados ficam guardados no tablet.
- **Máquinas:** lista separada por vírgula, por exemplo `P-01 Pulverizador, R-01 Roçadeira`.
- **Faixa de trabalho (m):** largura usada para calcular a área. O padrão é 5 m, a entrelinha usada em citros.
- **Vazão (L/ha)** e **caixas por carga:** usadas para estimar calda e caixas.
- **Modo simulação de GPS:** para testar no escritório. O trator anda sozinho pelas linhas da quadra escolhida, a 1×, 10× ou 60×. Os lançamentos feitos assim ficam marcados como `simulado`.
- **Baixar lançamentos (CSV)** e **Testar envio**.

## Ligar à planilha Google (quando quiser)

1. Crie uma planilha nova no Google Sheets, por exemplo "Cabine – apontamentos".
2. Na planilha, abra **Extensões › Apps Script**. Apague o conteúdo, cole o arquivo `apps-script/Code.gs` e salve.
3. Clique em **Implantar › Nova implantação**. No tipo, escolha **App da Web**, com **Executar como: Eu** e **Quem pode acessar: Qualquer pessoa**. Clique em **Implantar** e autorize.
4. Copie o endereço que termina em `/exec`.
5. No tablet, abra **Ajustes**, cole o endereço, toque em **Testar envio** e depois em **Salvar**.

A planilha cria sozinha as abas **Lançamentos** e **Ocorrências**. As fotos vão para a pasta **Cabine - fotos** no Google Drive, e o link de cada foto fica na planilha. Registros repetidos são ignorados.

O endereço `/exec` aceita gravações de quem tiver o link. Não o divulgue fora da equipe.

## O que validar no campo (calibração)

| Item | Regra atual | O que observar |
|---|---|---|
| Parado | Velocidade abaixo de 0,7 km/h por mais de 2 min | Paradas curtas, de menos de 2 min, entram como trabalho. Ver se 2 min é o tempo certo. |
| Manobra | Curva de mais de 60° em cerca de 20 s, a menos de 30 m da divisa | Comparar com o tempo real de cabeceira. |
| Deslocamento | Em movimento fora das quadras | Estradas internas e trajeto até a sede. |
| Área | Distância trabalhando × faixa | Comparar com a área da quadra quando a operação cobrir a quadra inteira. |
| Quadra | Polígonos do Google Earth | Bordas e carreadores com GPS de ±5 m. |
| Sem GPS | Sem posição por mais de 20 s | Locais com sinal ruim. |

## Arquivos

- `index.html`, `app.js`: a tela e a lógica do app.
- `dados.js`: as quadras (T01, T02, T03, T05) e os limites da imagem de satélite. A T04 entra aqui quando chegar.
- `img/sat.jpg`: a imagem do Google Earth (© 2026 Airbus), usada como fundo offline.
- `sw.js`: guarda o app no tablet para funcionar offline. Troque a versão a cada publicação.
- `manifest.webmanifest`, `icons/`: instalação como app.
- `vendor/`: Leaflet 1.9.4, a biblioteca do mapa.
- `apps-script/Code.gs`: o script da planilha.
