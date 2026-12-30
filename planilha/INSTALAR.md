# Instalar a Eletiva WEB na sua escola

> **Versão vigente: distribuição · passo 1.** O selo
> **“Eletiva WEB · distribuição · passo 1”** aparece no topo da página
> instalada — é a prova de qual cópia abriu. Backend (`Codigo.gs`) e
> tela (`EletivaWEB.html`) formam um par: instale os dois juntos e não
> misture arquivos de versões diferentes.

Você precisa de uma conta Google da escola (ou do professor/coordenador
responsável). Nada é instalado em servidor de terceiros: a Eletiva WEB
mora numa planilha da sua conta, e os dados da escola ficam nela. Cada
escola copia para a própria conta e é dona dos próprios dados — o
projeto não arquiva dados de nenhuma escola.

Quem só quer conhecer antes usa a **demonstração** (o `index.html` na
raiz deste repositório, com dados fictícios e e-mail simulado). A
demonstração é para conhecer; esta edição em planilha é para a escola
funcionar.

## Antes de começar: os três endereços

Há três endereços que não devem ser confundidos:

1. **Endereço `/copy`** (da planilha-modelo): instala uma cópia própria
   na sua conta. É o link de instalação, e é por ele que este roteiro
   começa.
2. **Endereço `/exec`** (do aplicativo implantado): abre a Eletiva WEB
   da sua escola já instalada. É o link que os estudantes usam para se
   inscrever e a coordenação usa no dia a dia — compartilhe com os
   estudantes da sua escola, nunca como link público de instalação.
3. **Repositório** (onde você está lendo isto): guarda o kit — código e
   roteiro. Ver a tela do repositório está correto; a instalação
   acontece na conta da escola, seguindo os passos abaixo.

Trocar `/exec` por `/copy` (ou o contrário) não converte um endereço no
outro — só quebra o link.

## ⚠ Alerta antes de autorizar o Google

Durante a instalação, o Google vai pedir autorização. Saiba antes o
que vai aparecer:

- **Escolha da conta**: use a conta dona da cópia da planilha. A cópia,
  o aplicativo e todos os dados ficam nessa conta — e é dela que saem
  os e-mails de confirmação para os estudantes.
- **Aviso de aplicativo não verificado**: como o código é colado pela
  própria escola, o Google pode mostrar “O Google não verificou este
  app”. O caminho é **Avançado → Acessar (nome do projeto)**. Só
  prossiga se você colou o código deste kit, sem alterações de origem
  desconhecida.
- **Permissões pedidas**: acesso à planilha da cópia (guardar
  estudantes, eletivas, inscrições e administradores) e envio de
  e-mail (a confirmação de inscrição ao e-mail institucional do
  estudante). É isso que faz o aplicativo funcionar; sem autorizar,
  ele não abre nem envia confirmação.
- **Conta institucional pode ser bloqueada**: contas de escola/rede
  administradas podem impedir cópia, implantação ou autorização por
  regra do administrador. Isso é regra da conta, não erro seu. As
  saídas são pedir a liberação ao administrador da rede ou instalar
  numa conta pessoal do responsável, ciente de que os dados moram
  nela.

## 1. Copie a planilha-modelo

Abra o link de cópia e clique em **Fazer uma cópia**:

> [Copiar a planilha-modelo da Eletiva WEB](https://docs.google.com/spreadsheets/d/1oYRgVSOyGvfxPJaF0D4ix2uljPAbzzoGruSKKFVcudQ/copy)

A cópia nasce só com a estrutura — nenhum estudante, nenhuma eletiva,
nenhum administrador. Renomeie para algo como **Eletiva WEB — nome da
escola** e guarde na pasta da escola no Drive. Trabalhe sempre na
**sua cópia** — nunca na planilha-modelo. As abas `Config`,
`Estudantes`, `Eletivas`, `Inscricoes` e `Admins` são criadas ou
completadas pelo aplicativo, sem apagar dados que já existam.

## 2. Cole o backend e a tela no Apps Script da cópia

1. Na planilha copiada, abra **Extensões → Apps Script**.
2. No arquivo de código (`Codigo.gs`), apague todo o conteúdo e cole
   todo o conteúdo de [`Codigo.gs`](Codigo.gs). Salve.
3. Crie um arquivo HTML chamado exatamente **EletivaWEB** (menu
   **+ → HTML**; o editor acrescenta o `.html` sozinho), apague o
   conteúdo de exemplo e cole todo o conteúdo de
   [`EletivaWEB.html`](EletivaWEB.html). Salve.

O nome precisa ser exatamente **EletivaWEB**: é o arquivo que o backend
abre. Se ficar `Index` ou `EletivaWEB.html.html`, a página não abre.

## 3. Implante como aplicativo da web

1. No Apps Script, clique em **Implantar → Nova implantação**.
2. Tipo: **Aplicativo da web**.
3. Executar como: **Eu** (a conta dona da planilha — é ela que envia
   os e-mails de confirmação).
4. Quem pode acessar: os estudantes precisam abrir o link para se
   inscrever. Em domínio escolar, “qualquer pessoa no domínio” costuma
   bastar; fora dele, “qualquer pessoa com o link”. A proteção dos
   dados não está no endereço: a senha da coordenação é conferida no
   servidor e o estudante só enxerga os próprios dados, entrando com
   RA + e-mail institucional.
5. Clique em **Implantar**, autorize quando o Google pedir (veja o
   alerta acima) e copie o endereço terminado em **`/exec`** — é o
   link da sua escola, para enviar aos estudantes.

> Ao atualizar o código depois, salvar não basta: use
> **Implantar → Gerenciar implantações → editar (lápis) → Versão: Nova
> versão → Implantar**. O endereço `/exec` continua o mesmo. Cópias já
> instaladas **não se atualizam sozinhas**: cada atualização futura
> exige colar o novo par de arquivos e reimplantar em nova versão.

## 4. Primeira abertura: crie o administrador master

Abra o endereço `/exec`. Na primeira vez, a tela pede para **criar o
administrador master** (nome, usuário e senha seus — não existe senha
padrão embutida). Crie e entre no painel da coordenação.

## 5. Primeiro uso

1. Em **Configurações**: nome da escola, logotipo, número de
   prioridades (2 ou 3) e inscrições abertas ou fechadas.
2. Em **Estudantes → Importar lista colada**: cole
   `RA, nome, turma, e-mail institucional` (uma linha por estudante),
   confira a prévia e importe só os marcados. Duplicados e linhas
   incompletas vêm sinalizados na prévia.
3. Em **Eletivas → Nova eletiva**: cadastre cada eletiva (descrição,
   objetivos, metodologia, professor, dia e horário, vagas) e marque
   as turmas que podem se inscrever — nenhuma marcada significa
   todas.
4. Envie o endereço `/exec` aos estudantes. Eles entram com **RA +
   e-mail institucional**, escolhem as prioridades e recebem protocolo
   e comprovante; a confirmação vai também para o e-mail cadastrado.
   Inscrever **não consome vaga**.
5. Encerrado o prazo: **Alocação → Ver prévia → Executar alocação**.
   Só aí as vagas são distribuídas — 1ªs prioridades, depois 2ªs,
   depois 3ªs. Quem não couber fica em lista de espera; remanejamento
   manual fica na aba **Inscrições**, com registro de quem fez e
   quando.

## Teste curto de conferência (5 minutos)

Faça nesta ordem, numa cópia de teste ou antes de abrir para a escola:

1. Abra o `/exec`: o selo **“Eletiva WEB · distribuição · passo 1”**
   está no topo e, no primeiro acesso, aparece a tela de criar o
   administrador master.
2. Crie o master, cadastre 2 estudantes de teste (um com o seu
   e-mail) e 2 eletivas com **1 vaga** cada.
3. Saia, entre como o primeiro estudante (RA + e-mail), escolha as
   prioridades e confirme: aparece o comprovante com protocolo e
   chega o e-mail de confirmação.
4. Entre como o segundo estudante pedindo a mesma eletiva em 1ª
   prioridade: a inscrição também é aceita — inscrição não consome
   vaga.
5. Volte à coordenação → **Alocação → Ver prévia**: um aloca na 1ª
   opção, o outro cai para a 2ª. Execute e confira na aba
   **Inscrições**, incluindo o status do e-mail de cada um.
6. Na tela inicial, **Consultar comprovante**: RA + protocolo mostra o
   comprovante com a situação atualizada.
7. Recarregue a página: os dados continuam lá, sem duplicar.

Se algum passo falhar, anote a mensagem exata da tela — é ela que diz
onde parou.
