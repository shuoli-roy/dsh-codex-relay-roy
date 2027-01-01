# DSH-Codex Relay — 0.4.0

Autor: shuoli-roy · Repositório: https://github.com/shuoli-roy/dsh-codex-relay · Licença: MIT

DSH-Codex Relay executa a CLI nativa do Codex no Linux, dentro do WSL, a partir do DeepSeek Harness. O plug-in se chama **DSH-Codex Relay**; em Agent presets, o preset aparece como **DSH-Codex relay** (r minúsculo). É um plug-in mantido de forma independente, não um componente oficial do DSH ou da OpenAI.

## Instalação

1. Abra **Plugins → Add plugin** na barra lateral esquerda.
2. Recomendado: adicione o endereço Git fixado em um commit completo de 40 caracteres:
   `git+https://github.com/shuoli-roy/dsh-codex-relay.git#<commit completo de 40 caracteres>`
   A página de cada versão no repositório traz o endereço com o SHA completo real.
3. Você também pode baixar o `.tgz` em **Releases** e instalá-lo pela mesma entrada. Cópias instaladas por Git permitem atualização com um clique na página do plug-in; cópias `.tgz` e de Release precisam ser atualizadas manualmente.

Antes de remover o pacote antigo `dsh-codex-relay-roy` (0.3.0-roy.40), conclua os turnos e trabalhos de manutenção ativos e faça backup do seu perfil do DSH. Não habilite o pacote antigo e o novo ao mesmo tempo: ambos registram o host do Relay e o preset `relay-codex`. A atualização não remove os arquivos de conta nem o histórico de sessões existentes. Substituições no perfil que citam o nome antigo do pacote ou módulo podem precisar de correção para os novos nomes de linha e módulo; revise-as e faça backup do perfil antes. Não é uma migração de configuração com um clique garantida.

## Configurações e recursos

Abra **Plugins → DSH-Codex Relay** na barra lateral. A aba **Settings** da página do plug-in contém **Account**, **Models**, **Network**, **Connection** e **Session import**, seguidas do painel **Plugin updates** e da seção **Advanced Debug**. A ação **Configure** da linha `relay-codex-host` abre a mesma página do Relay. A antiga entrada Settings → configurações de plug-ins não é mais usada.

Gerencie perfis isolados de conta do Codex e o login; obtenha os modelos da CLI nativa e escolha modelo, esforço e nível de serviço; inspecione e salve explicitamente as configurações de proxy suportadas; verifique o ambiente Linux e faça manutenção da CLI; e escaneie um workspace, revise e importe explicitamente threads do Codex. Apenas abrir as configurações ou Session import não inicia verificação nem importação.

O Relay também oferece a bancada (tarefas, revisão de arquivos, Undo protegido e atividade), entregas de imagens e documentos e cartões nativos de perguntas. As imagens usam o armazenamento de anexos e a galeria do DSH. Alguns controles legados ainda dependem de detalhes internos da UI do Host; por isso, esta versão não afirma ter eliminado todos os riscos de interface entre versões.

Para uma nova sessão, escolha o preset de agente **DSH-Codex relay**. O nome do plug-in continua **DSH-Codex Relay**. As estatísticas podem exibir o preset como `Dsh-Codex Relay (relay-codex)`.

## Atualizações

A página do plug-in lê as tags do GitHub deste repositório e mostra a versão atual e a última versão publicada. Use **Verificar novamente** para atualizar a verificação. Quando há uma versão mais recente e o DSH informa que esta cópia veio do repositório Git esperado, aparece **Atualizar para vX**. O gerenciador de plug-ins nativo do DSH desativa brevemente o plug-in, remove a cópia antiga, instala a especificação Git fixada no commit e restaura a versão anterior se a instalação falhar. Em alguns casos é necessário reiniciar o DSH; siga o aviso de reinício da página e aguarde a conclusão do trabalho ativo.

Os resultados da verificação ficam em cache por cerca de uma hora. Falhas de rede ou de limite da API do GitHub exibem uma mensagem e mantêm os downloads de Releases disponíveis; uma verificação falha não prova que a versão instalada está atualizada. Em cópias `.tgz` e de Release, a página explica que a atualização é manual: baixe o novo arquivo em **Releases** e substitua o pacote pelo gerenciador de plug-ins do DSH. Não edite o perfil manualmente nem exclua módulos instalados.

## Perguntas, respostas assíncronas e cobrança

- Fechar ou ignorar um cartão de pergunta nunca concede permissão. Solicitações RPC sensíveis e desafios de segredo ou autorização não devem ser inseridos no cartão geral de perguntas; pedidos de permissão com escopo de sessão continuam usando o serviço de aprovação do DSH.
- Uma pergunta síncrona do Codex aguarda sua resposta RPC correspondente. Um cartão assíncrono pode ser respondido enquanto o trabalho nativo continua. Se o turno já tiver terminado, as respostas enviadas são combinadas em um acompanhamento comum do DSH depois que os cartões são resolvidos, o que pode iniciar um novo turno faturável. Envios expirados ou não confirmados não são tentados novamente de forma automática; verifique a sessão antes de reenviar.
- Um cartão assíncrono ativo expira 15 minutos após a conclusão, em um novo turno, em mudança de vínculo, conta ou conexão, no cancelamento ou na desmontagem. Reabrir o histórico nunca reenvia uma resposta.

## Segurança e conta

- Use apenas um ambiente WSL, uma CLI Linux Codex e softwares locais confiáveis. Verificações de layout do pacote não são atestação criptográfica.
- O perfil opcional de OpenAI API é cobrado separadamente de uma assinatura do ChatGPT e não mostra cota nem saldo do ChatGPT. Digite a chave apenas no campo mascarado de Account. A CLI oficial selecionada a armazena em texto simples no `auth.json` do perfil privado dedicado; o Relay não mantém um segundo armazenamento de credenciais. Nunca use um `CODEX_HOME` padrão ou compartilhado para esse perfil.
- **Show full key** é uma ação explícita e separada do proprietário para o perfil de API dedicado. Ela é apagada ao ocultar, perder o foco, trocar de aba, fechar as configurações, trocar de perfil ou após 30 segundos. Evite compartilhar a tela enquanto estiver visível e nunca cole chaves no chat ou em logs.
- Trocar de conta ou modo, atualizar o status, obter modelos ou desativar o Relay não encerra a sessão nem remove arquivos de conta ou histórico. Instalar o Relay não faz login, não altera o modelo padrão nem atualiza a CLI. A manutenção da CLI exige confirmação separada e ambiente ocioso; instalações não suportadas ou personalizadas precisam de atualização manual.
- Uma resposta assíncrona enviada após a conclusão do turno pode ser cobrada como um novo turno. Não digite segredos em nenhuma resposta.

## Créditos

Upstream: relay-dsh-plugin-codex v0.2.4 de yangbobo2021 e Relay contributors (MIT, Copyright (c) 2026 yangbobo2021 and Relay contributors); base dsh-codex-native-wsl 0.3.0-wsl.2 fornecida pelo usuário. A interação das configurações de rede e a classificação das sondagens foram inspiradas no DSH-Codex Connect (Frank Song, Apache-2.0); a classificação do estado de atualização e a comparação de versões foram adaptadas do DS Harness Remote 0.7.0 (MIT, Copyright (c) liguobao). A licença MIT, NOTICE, PROVENANCE, docs/licenses e os avisos de origem dos componentes são mantidos. Autor: shuoli-roy.
