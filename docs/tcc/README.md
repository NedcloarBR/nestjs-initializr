# Trabalho de Conclusão de Curso

O NestJS Initializr nasceu como o TCC de **Miguel Alexandre Uhlein** no curso superior de tecnologia em **Análise e Desenvolvimento de Sistemas** da **Faculdade de Tecnologia SENAI Porto Alegre**, com orientação do Prof. Gustavo Brand. Ele foi apresentado em 2026.

**Título:** Desenvolvimento de uma Ferramenta Web para Geração Modular e Personalizável de Boilerplates do Framework NestJS

## Documentos

| Arquivo | O que é |
| --- | --- |
| `ANEXO 1 - PROPOSTA PARA ELABORAÇÃO DO TCC - MIGUEL ALEXANDRE UHLEIN.pdf` | Proposta: problema, objetivos e plano do trabalho |
| `NestJS Initializr - TCC - Seminario de Andamento.pptx` | Apresentação do seminário de andamento |
| `NestJS Initializr - TCC - MONOGRAFIA.docx` / `.pdf` | Monografia |
| `NestJS Initializr - TCC - ARTIGO.docx` | Artigo científico com o resumo do trabalho |
| `NestJS Initializr - TCC - BANNER.pptx` | Banner da apresentação final |

## Resultados

A validação foi feita com um formulário respondido por 40 desenvolvedores e com testes comparativos com 16 usuários, que fizeram a mesma tarefa de configuração no NestJS Initializr, no NestJS CLI, no Brocoders Boilerplate e no Spring Initializr. Nesses testes, a ferramenta:

- reduziu o tempo médio de setup em 64%;
- exigiu 84% menos ajustes manuais;
- teve 97% de aceitação entre os respondentes brasileiros do formulário e 100% de intenção de uso entre os participantes dos testes.

## Diferenças em relação ao projeto atual

Os documentos descrevem o projeto como estava na entrega. Depois disso, o projeto continuou como open source:

- **Plugins:** de 9 na entrega para mais de 50 hoje, incluindo bancos de dados, filas, autenticação, observabilidade e os pacotes oficiais do NestJS 12.
- **Descoberta dos plugins:** os plugins eram encontrados no build pelo `require.context()` do Webpack; hoje são importados ao iniciar o backend (`core/plugin-loader.ts`).
- **Interface:** passou por uma nova identidade visual (`docs/DESIGN_SYSTEM.md`).
