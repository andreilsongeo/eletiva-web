# Eletiva WEB

Inscrição de estudantes em disciplinas eletivas com prioridades 1–3,
protocolo e comprovante, e gestão completa para a coordenação: catálogo
rico de cada eletiva (descrição, objetivos, metodologia, professor,
horário, vagas e turmas permitidas), importação de estudantes em massa,
alocação justa das vagas, lista de espera, remanejamento e relatórios
imprimíveis.

A Eletiva WEB faz parte do **Escola em Módulos**, um conjunto de
ferramentas de rotinas escolares que compartilham uma base comum de
cadastros: elaborado por professores, para professores e escolas
públicas.

Este repositório guarda o kit da Eletiva WEB nas suas **duas edições**.
Ver a tela do repositório está correto: ele não é o aplicativo de
nenhuma escola e não contém dado real de escola, professor ou
estudante.

## Demonstração — conhecer no navegador

O arquivo [`index.html`](index.html) é a demonstração: abre direto no
navegador, sem conta, sem banco online e **sem salvamento em servidor**.
Ela nasce com uma escola fictícia de exemplo — eletivas, estudantes e
inscrições de mentira, incluindo uma eletiva disputada, para a alocação
e a lista de espera aparecerem sem esforço.

Um botão alterna entre **“Ver como estudante”** e **“Ver como
coordenação”**: de um lado, entrar com um RA de exemplo, escolher as
prioridades e receber protocolo e comprovante; do outro, cadastrar
eletivas, importar a lista de estudantes, rodar a alocação com prévia,
remanejar e gerar relatórios. O e-mail de confirmação é **simulado e
dito na tela** — na edição instalada, ele é enviado de verdade ao
e-mail institucional do estudante.

Como nada fica salvo online, a guarda do que você mexer é o arquivo de
backup: **Baixar backup (JSON)** para guardar, **Abrir backup** para
retomar, e **Recomeçar a demonstração** para voltar ao modelo. A
demonstração é para conhecer e degustar; para a escola funcionar, a
edição em planilha é o caminho.

## Edição planilha — instalar na sua escola

A pasta [`planilha/`](planilha/) traz a edição que mora numa planilha
Google da própria escola, com Apps Script na conta de quem instala. A
instalação acontece na conta da escola — o repositório só guarda o kit
e o roteiro. Siga o passo a passo em
[`planilha/INSTALAR.md`](planilha/INSTALAR.md): copiar a
planilha-modelo, colar backend e tela no Apps Script da cópia,
implantar como aplicativo da web e criar o administrador master na
primeira abertura.

Cada escola copia para a própria conta e é dona dos próprios dados.
Não há servidor central e o projeto não arquiva dados de nenhuma
escola.

### As regras que protegem a inscrição

- **Senha nunca no navegador:** o login da coordenação é conferido no
  servidor, a senha fica guardada embaralhada (hash com sal) e, antes
  do login, a tela não recebe lista de estudantes, inscrições nem
  administradores. Não existe senha padrão: a escola cria o
  administrador master no primeiro acesso.
- **Estudante entra com RA + e-mail institucional**, conferidos no
  servidor, e enxerga só os próprios dados e as eletivas da sua turma.
  O comprovante pode ser consultado depois por RA + protocolo.
- **Inscrever não consome vaga:** a inscrição registra as prioridades
  1–3; as vagas são distribuídas numa fase separada de alocação, com
  prévia antes de gravar — primeiro todas as 1ª opções, depois as 2ª
  de quem ficou de fora, depois as 3ª. Quem não couber fica em lista
  de espera ordenada, e a coordenação pode remanejar manualmente, com
  registro de quem fez e quando. Acaba a corrida por ordem de clique.
- **Confirmação no e-mail institucional:** ao inscrever, o estudante
  recebe nome, turma, prioridades, protocolo e data/hora no e-mail
  cadastrado. A coordenação vê o status de cada envio (enviado,
  falhou, sem e-mail) e pode reenviar; falha de e-mail nunca bloqueia
  a inscrição nem o comprovante, e quem não tem acesso ao e-mail volta
  ao sistema e consulta o comprovante pelo protocolo.

> O endereço `/exec` do aplicativo de uma escola é o link que os
> estudantes abrem para se inscrever. Ele é de uso daquela escola:
> compartilhe com os estudantes dela, não como link público de
> instalação — instalar é sempre pelo link `/copy` da planilha-modelo,
> seguindo o roteiro.

## Apoie o projeto

O Escola em Módulos é uma iniciativa individual, sem patrocínio nem
anunciantes. Se a ferramenta ajudar a sua escola e você quiser
colaborar para ela continuar, veja como em
[escolaemmodulos.com.br](https://escolaemmodulos.com.br/). A
colaboração é voluntária: nada fica bloqueado para quem não contribui.
