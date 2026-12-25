<img src="icone/violao.svg" width="96" align="right" alt="">

# Violão

Programa de Windows para aprender músicas no violão a partir de tablaturas. Ele toca a música, mostra como usar a mão esquerda e ouve você tocar. Gratuito, em português e sem precisar de internet.

**[Baixar a versão mais recente](../../releases/latest)**

![Tela principal, com a posição da mão agora e a próxima](docs/tela.png)

## Como aprender uma música

1. Abra a tablatura e clique na aba **Aprender**.
2. Clique em **Começar**. O programa divide a música em trechos curtos e treina um de cada vez:
   - cada **posição** da mão, corda por corda;
   - as **trocas** de posição mais difíceis, repetidas algumas vezes;
   - o trecho **nota por nota**, esperando você acertar;
   - o trecho **com a música**, de 50% até a velocidade normal.
3. O que você já sabe fica marcado. Na próxima vez, clique em **Continuar**.

Não precisa seguir a ordem: clique em qualquer etapa para treinar só ela. Sem microfone também funciona, passando as notas à mão.

![Uma aula: a mão no braço do violão e a próxima nota](docs/aprender.png)

## O que mais ele faz

### Mão esquerda

O programa sugere um dedo para cada nota e divide a música em **posições**: jeitos de pôr a mão que servem para várias notas seguidas. Acima da tablatura, escolha como ver:

- **Posições:** um número onde a mão muda. Passe o mouse para ver a mão no braço.
- **Desenhos:** a mão desenhada no ponto exato de cada troca.
- **Tablatura:** só a música.

Não gostou de um dedo? Clique nele e escolha outro. A correção vale também onde a passagem se repete.

![Desenhos da mão no ponto de cada troca](docs/posicoes.png)

### Tocar e praticar

- Som de violão gravado de verdade, com controle de velocidade, metrônomo e contagem.
- Repetição de um trecho, acelerando aos poucos. Arraste o mouse sobre a tablatura para escolher o trecho.
- **Praticar:** a música só avança quando você toca a nota certa.

### Afinador

Reconhece a corda sozinho e diz para que lado girar. Tem afinações alternativas.

![Afinador](docs/afinador.png)

### Biblioteca

- Pastas, busca, favoritas e tempo de estudo de cada música.
- Dificuldade calculada a partir da própria tablatura, de Iniciante a Avançado.
- Abre Guitar Pro (`.gp3`, `.gp4`, `.gp5`, `.gpx`, `.gp`), MusicXML, PDF, texto e áudio. A mão esquerda e as aulas precisam de uma tablatura em Guitar Pro ou MusicXML.
- Tema claro e escuro.

## Instalar

1. Baixe o `.zip` na página de [Releases](../../releases/latest).
2. Extraia a pasta inteira e abra `Violao.exe`.

O programa não tem assinatura digital, então o Windows pode mostrar um aviso na primeira vez. Nesse caso, clique em **Mais informações > Executar assim mesmo**.

O programa não vem com músicas. Ele procura as suas tablaturas em `Músicas\violao`; para usar outra pasta, clique em **Trocar pasta**. Você também pode arrastar um arquivo para a janela.

**Para atualizar,** troque a pasta do programa pela nova. As músicas e o seu progresso continuam como estão.

## Seus dados

Tudo fica no seu computador:

- Favoritas, progresso e dedos corrigidos ficam em `biblioteca.json`, na pasta das suas músicas. Para fazer uma cópia de segurança, copie essa pasta.
- O som do microfone é analisado na hora. Não é gravado nem enviado.

## Atalhos

| Tecla | Ação |
|---|---|
| Espaço | Tocar ou pausar. Na prática, ouvir a nota |
| `+` / `-` | Mudar a velocidade |
| `←` / `→` | Andar nota por nota, com a música parada ou na prática |
| `Esc` | Sair da prática |
| `Ctrl+B` | Mostrar ou esconder a lateral |
| `Ctrl+F` | Buscar |
| `Ctrl+T` | Afinador |
| `Ctrl+O` | Abrir arquivo |

## Limites conhecidos

- **Os dedos são uma sugestão.** Nas músicas que já vinham com dedos escritos, a sugestão coincide em cerca de 3 de cada 4 notas. Os dedos do arquivo e os que você escolhe têm prioridade.
- **Acordes cheios** são reconhecidos com menos precisão do que notas soltas e pares.
- **As aulas** só foram testadas com som de violão sintetizado. Se o programa não reconhecer o que você toca, [conte qual foi a nota](../../issues).
- **A dificuldade** é uma estimativa. Ela não percebe digitação incômoda nem suingue.
- Só foi testado no Windows 11.

## Para quem programa

Precisa do [Node.js](https://nodejs.org).

```
npm install
npm start        # abre o programa
npm test         # confere a digitação, o roteiro e o reconhecimento de notas
npm run gerar    # gera o programa em pronto/
```

É um programa em [Electron](https://www.electronjs.org), em JavaScript puro, sem etapa de compilação.

| Onde | O que tem |
|---|---|
| `main.js`, `preload.js` | Janela, arquivos e biblioteca |
| `ui/digitacao.js` | Escolhe os dedos e divide a música em posições |
| `ui/roteiro.js`, `ui/aprender.js` | Roteiro de estudo e aulas |
| `ui/mao.js`, `ui/posicoes.js`, `ui/braco.js` | Mão esquerda na tela |
| `ui/ouvido.js`, `ui/altura.js` | Reconhecimento de notas e afinador |
| `testes/` | Testes automáticos |
| `ferramentas/` | Gerar o ícone, converter alphaTex em Guitar Pro e avaliar a digitação em uma pasta de tablaturas |

## Créditos

- [alphaTab](https://alphatab.net), de Daniel Kuschny e colaboradores (MPL-2.0): leitura, desenho e reprodução das tablaturas. Inclui a fonte Bravura (OFL 1.1) e o banco de sons Sonivox (Apache 2.0).
- [Spanish Classical Guitar](https://freepats.zenvoid.org/Guitar/acoustic-guitar.html), do projeto FreePats (CC0): som do violão.
- [Electron](https://www.electronjs.org) (MIT).

## Licença

[0BSD](LICENSE): use, copie, modifique e distribua como quiser, até comercialmente, sem precisar dar crédito. Os componentes listados em Créditos continuam com as licenças deles.
