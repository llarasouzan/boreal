# Boreal

Um sequenciador musical no navegador em que cada nota acende um trecho de aurora boreal, em tempo real.

**[Abrir o Boreal](https://laraemi.github.io/boreal/)**

![Tela do Boreal: a aurora no céu e, embaixo, a grade de notas na neve](docs/boreal.jpg)

## O que dá para fazer

- Compor em quatro camadas (sinos, cordas, baixo e batida), clicando ou arrastando na grade.
- Tocar direto no céu, sempre dentro da escala escolhida.
- Começar por uma das quatro músicas prontas ou pedir um improviso.
- Ligar a **Deriva**, que muda uma nota dos sinos a cada compasso.
- Copiar um link que contém a música inteira, sem servidor nem cadastro.
- Baixar quatro compassos em WAV.
- Ver só o céu, ocupando a janela inteira.

As cores das camadas vêm das emissões reais da aurora: 427,8 nm, 557,7 nm, 630,0 nm e a faixa perto de 670 nm.

## Como rodar

Você precisa do [Node.js](https://nodejs.org) 20 ou mais novo. Não há dependências para instalar.

```sh
npm start
```

Abra <http://localhost:4173>. Abrir o `index.html` com dois cliques não funciona, porque o navegador bloqueia módulos JavaScript fora de um servidor. A página carrega Bootstrap, ícones e fonte de CDNs, então precisa de internet.

Para rodar os testes:

```sh
npm test
```

## Atalhos

| Tecla | Ação |
| --- | --- |
| `Espaço` | Tocar ou pausar |
| `1` a `4` | Trocar de camada |
| `I` | Improvisar |
| `F` | Ver só o céu |
| `Ctrl` + `Z` | Desfazer |
| Setas e `Enter` | Andar pela grade e marcar |

## Tecnologias

- **Bootstrap 5.3** para navbar, menu, painel lateral, modal, avisos e formulários, com tema próprio em CSS.
- **JavaScript puro** em módulos ES, sem etapa de build.
- **Web Audio API** para sintetizar todos os sons.
- **WebGL** para desenhar o céu com um fragment shader.

## Estrutura

```
index.html        página e componentes Bootstrap
css/boreal.css    tema e layout
js/app.js         interface e ligação entre as partes
js/audio.js       instrumentos, agendador e renderização offline
js/aurora.js      shader e energia da aurora
js/theory.js      escalas, camadas e improviso
js/state.js       músicas prontas e formato do link
js/wav.js         codificador WAV
test/             testes das funções puras
server.mjs        servidor local de desenvolvimento
```

Os detalhes de funcionamento estão em [docs/ARQUITETURA.md](docs/ARQUITETURA.md).

## Publicação

O site fica no GitHub Pages e é atualizado a cada envio para a branch `main`.

## Licença

[MIT](LICENSE)
