# Arquitetura

## Caminho de uma nota

1. A pessoa marca uma célula. `app.js` liga o bit daquele passo na máscara da linha.
2. A cada 25 ms, `Engine.schedule()` agenda no relógio do Web Audio os passos que caem nos próximos 120 ms. O relógio de áudio mantém o ritmo mesmo se a interface engasgar.
3. Cada passo agendado também entra em uma fila com o horário exato.
4. No quadro de animação, `Engine.due()` devolve só os passos cujo horário chegou. Assim a luz acompanha o som.
5. `Aurora.hit()` soma energia na coluna do céu que corresponde ao passo.

## Estado

A música é um objeto com `bpm`, `root`, `scale`, `swing`, `space`, `volumes` e `grid`. `grid[camada][linha]` é um inteiro de 16 bits, um por passo. A linha 0 é a mais grave.

## Formato do link

```
1.bpm.tom.escala.balanço.eco.v1.v2.v3.v4.grade
```

O primeiro campo é a versão do formato. A grade tem 128 dígitos hexadecimais: 4 camadas, 8 linhas, 4 dígitos por linha. `decode()` recusa textos malformados e limita números fora da faixa. O mesmo texto é salvo no `localStorage`.

Quando a pessoa edita a música, o link sai da barra de endereço, para que uma recarga abra a versão editada.

## Áudio

`Synth` recebe qualquer contexto de áudio. O mesmo código toca ao vivo (`AudioContext`) e gera o WAV (`OfflineAudioContext`).

| Camada | Síntese |
| --- | --- |
| Sinos | FM com modulador em 3,5 vezes a nota |
| Cordas | Três ondas dente de serra desafinadas e filtro passa-baixa |
| Baixo | Dente de serra filtrada mais uma senoide |
| Batida | Ruído filtrado e tons com queda de frequência |

O eco usa uma resposta ao impulso gerada na hora.

## Aurora

A energia vive em uma textura de 64 colunas por 4 linhas, uma linha por camada. O canal vermelho guarda a intensidade, que decai com o tempo; o alfa guarda a altura da nota. O shader desenha uma cortina por camada: a intensidade define brilho e alcance, e a nota define a altura.

Para poupar bateria, a densidade de pixels é limitada a 1,5 e o céu para de ser desenhado quando sai da tela. Com a preferência de movimento reduzido, as cortinas ficam paradas e só o brilho responde. Sem WebGL, um degradê em CSS assume o lugar do céu.

## Acessibilidade

As células são botões com `aria-pressed` e nome completo (nota, linha e passo). Só uma célula por vez entra na ordem do Tab; as setas movem o foco dentro da grade.

## Como estender

- **Nova escala:** acrescente um item no fim de `SCALES`, em `theory.js`. Não mude a ordem, porque os links guardam o índice.
- **Nova música pronta:** acrescente um item em `PRESETS`, em `state.js`, com `{ linha: [passos] }` para cada camada.
