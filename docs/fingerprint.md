# Fingerprint — Ostiva (CRM Omnichannel)

Registro prévio de identidade nas 6 dimensões (critério >= 4 de 6 contra os sistemas comparáveis do portfólio):

| Dimensão | Definição Ostiva |
|---|---|
| 1. Layout / composição | Central de roteamento em 3 zonas no Inbox (lista de conversas + fio central + contexto do contato sob demanda à direita) sobre campo cinza frio `#EEF0F2`; landing com diagrama vivo de roteamento (4 canais à esquerda -> nó losango central -> departamentos com atendente atribuído à direita), seguido de faixa de pipeline e prova de relatório SLA/conversão. |
| 2. Tipografia | Schibsted Grotesk (títulos, 500/600) + Source Sans 3 (interface 13–14px, peso máximo 600, `tabular-nums`) + Source Code Pro (horários, IDs de canal, códigos). Empacotadas localmente via `@fontsource` (latin + latin-ext, woff2, OFL), zero CDN. |
| 3. Cor / campo | Rail lateral ardósia escura `#1F2A33`, campo de trabalho cinza frio `#EEF0F2`, superfícies brancas `#FFFFFF`, tinta `#182126`, ação primária laranja queimado `#C24E12` (texto branco, contraste AA), apoio azul-ardósia `#46617A` restrito a links/info, traço `#D8DEE3`. Sem gradiente decorativo, sem pastel. |
| 4. Forma | Losango laranja queimado (quadrado rotacionado 45°, cantos 6px) com ícone `Waypoints` branco; raio máximo 6px em controles e 8px em cartões; balão de conversa com raio 12px em um lado só; elevação funcional sem sombra decorativa; status sempre cor + ícone + rótulo. |
| 5. Navegação | Rail lateral ardósia colapsável (rótulos <-> só ícones, estado persistido) sem contadores na navegação; topo fino com busca global, seletor de idioma (bandeiras SVG + sigla) e conta; celular 390px com barra inferior + Mais e conversa em tela cheia com retorno. |
| 6. Movimento | Mensagens assentando em stagger (`transform`/`opacity`) dos canais ao nó central e departamentos na landing; confirmação inline no próprio controle sem modal para ações reversíveis; `prefers-reduced-motion` totalmente estático e legível. |

## Diferenciação registrada

- Contra sistemas de inbox/mensageria e CRM do portfólio (Texlo, Bazex, Velmia, Vekaro, Habora, Mirton, Lelko, Trunva, Tovena, Dofri, Jovara, Sazumi, Bivon): difere em 6/6 dimensões (paleta ardósia + laranja queimado sobre cinza frio; trio Schibsted Grotesk + Source Sans 3 + Source Code Pro; marca losango `Waypoints`; rail colapsável sem badges numéricos + inbox de 3 zonas; diagrama de roteamento em 3 colunas com stagger + confirmação inline).
- Notas de domínio: consulta RDAP `https://rdap.registro.br/domain/ostiva.com.br` em 21/12/2026 retornou HTTP 404 (sem registro ativo retornado). INPI não verificado.
