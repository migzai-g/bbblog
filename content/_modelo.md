---
title: título da página
section: projetos
order: 2
date: 2026-11-26
subtitle: texto curto embaixo do título (opcional)
summary: frase que aparece na listagem (opcional)
link: https://exemplo.com
linkText: texto do botão de link (opcional)
draft: true
---

Como usar: copie este arquivo, renomeie (ex.: `meu-jogo.md`) e apague a linha `draft: true`.
Arquivos que começam com `_` são ignorados pelo build.

Campos do topo:

- `section`: `projetos` ou `estudos` (veja site.config.json). Sem `section`, vira uma página solta (ex.: `sobre.md` → sobre.html).
- `order`: menor aparece primeiro. Sem ele, ordena por `date` (mais novo primeiro).
- `draft: true`: não é publicado (aparece só em `node build.js --serve`).

Texto: parágrafos separados por linha em branco. Dá para usar **negrito**, *itálico*, `código`, [links](https://exemplo.com), listas, citações com `>` e imagens `![alt](static/foto.png)`.

Imagens e arquivos ficam na pasta `static/`; o caminho é sempre a partir da raiz do site.