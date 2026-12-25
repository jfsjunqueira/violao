<img src="icone/violao.svg" width="96" align="right" alt="">

# Violão

Programa de Windows para abrir, ouvir e estudar tablaturas de violão. Gratuito, em português e funciona sem internet.

![Tela principal](docs/tela.png)

## O que ele faz

- **Abre** Guitar Pro (`.gp3`, `.gp4`, `.gp5`, `.gpx`, `.gp`), MusicXML, PDF, texto e áudio.
- **Toca** a tablatura com som de violão gravado de verdade, com controle de velocidade, metrônomo, repetição de trecho e aceleração gradual.
- **Modo prática:** ouve você pelo microfone e só avança quando a nota certa é tocada.
- **Mão esquerda:** sugere os dedos e divide a música em posições numeradas. Passe o mouse no número para ver a mão no braço, ou abra os desenhos na própria música, no ponto exato de cada troca. Clique em um dedo do painel para corrigir.
- **Afinador** com detecção automática da corda e afinações alternativas.
- **Biblioteca** com pastas, busca, favoritas, tempo de estudo e **dificuldade calculada** a partir da própria tablatura.
- Tema claro e escuro.

![Posições da mão esquerda](docs/posicoes.png)

![Afinador](docs/afinador.png)

## Instalar

1. Baixe o `.zip` na página de [Releases](../../releases).
2. Extraia a pasta inteira e abra `Violao.exe`.

O programa não tem assinatura digital, então o Windows pode mostrar um aviso na primeira vez. Nesse caso, clique em **Mais informações > Executar assim mesmo**.

O programa não vem com músicas. Clique em **Trocar pasta** e escolha a pasta onde estão as suas tablaturas, ou arraste um arquivo para a janela. O som do microfone é analisado no seu computador e não é gravado nem enviado.

## Atalhos

| Tecla | Ação |
|---|---|
| Espaço | Tocar ou pausar |
| `+` / `-` | Mudar a velocidade |
| `←` / `→` | Andar nota por nota (parado) |
| `Ctrl+B` | Mostrar ou esconder a lista |
| `Ctrl+F` | Buscar |
| `Ctrl+T` | Afinador |
| `Ctrl+O` | Abrir arquivo |

## Limites conhecidos

- No modo prática, notas soltas e pares são reconhecidos bem melhor do que acordes cheios.
- A dificuldade é uma estimativa. Ela não percebe digitação incômoda nem suingue.
- A digitação é uma sugestão. Nas peças que já vinham com dedos escritos, ela coincide em cerca de 3 de cada 4 notas. Dedos do arquivo e os seus têm prioridade.
- Só foi testado no Windows 11.

## Rodar pelo código

Precisa do [Node.js](https://nodejs.org).

```
npm install
npm start
npm run gerar    # gera o programa em pronto/
```

A pasta `ferramentas/` tem os scripts usados para gerar o ícone e converter alguns PDFs e MIDIs em Guitar Pro. Os de PDF foram feitos para arquivos específicos e podem não servir para outros.

## Créditos

- [alphaTab](https://alphatab.net), de Daniel Kuschny e colaboradores (MPL-2.0): leitura, desenho e reprodução das tablaturas.
- [Spanish Classical Guitar](http://freepats.zenvoid.org/Guitar/acoustic-guitar.html), do projeto FreePats (CC0): som do violão.
- [Electron](https://www.electronjs.org) (MIT).

## Licença

[0BSD](LICENSE): use, copie, modifique e distribua como quiser, até comercialmente, sem precisar dar crédito. Os componentes listados em Créditos continuam com as licenças deles.
