# Studio Criativo — homologação
A branch studio-criativo adiciona uma biblioteca administrativa e um editor Canvas de elementos vetoriais, textos e logo dinâmica. As artes baseadas na identidade do cliente são convertidas em PNG base + smart_template, mantendo o editor inteligente atual. Cores fixas nunca são substituídas; vínculos por ponto de degradê são resolvidos no cadastro. Textos editáveis ficam acima da base e têm cor sólida para compatibilidade com o editor atual.
 
## Teste isolado
Abra /studio-demo.html no preview. Essa página utiliza os mesmos módulos de edição/renderização e dados fictícios armazenados no navegador. Ela não usa Supabase, credenciais, nem contas reais.

## Integração
1. Testar a demo, validar a interface e as exportações em desktop e mobile.
2. Aplicar a migração aditiva 20261217_011_creative_studio.sql no ambiente de homologação; testar RLS admin exclusivamente e isolamento por empresa.
3. Atualizar manage-client no ambiente de homologação. O novo campo creative_profile é opt-in e a função prepara uma cópia dos modelos publicados antes de criar o login. Clientes criados pela versão antiga não geram modelos.
4. Homologar cadastro de empresa nova, PNGs, edição inteligente, reabertura de filtro individual e retry de geração. A geração dos PNGs ocorre no navegador administrativo; fila persistida permite retomar caso haja interrupção. Não reprocessa clientes antigos.
5. Só após homologação, promover a versão e a migração. Manter main e a versão anterior como rollback.

Os modelos geram cópias por empresa. Salvar um mestre atualiza automaticamente as artes e textos das cópias vinculadas e visíveis, reaplicando os dados da empresa e mantendo nome, categoria, ordem e disponibilidade. Cópias ocultas e filtros independentes permanecem intactos; excluir o mestre também não exclui as cópias. Ajustes individuais das cópias visíveis são substituídos ao salvar o mestre. A logo normalizada é um PNG transparente 1080×540 (2:1), sempre mantendo a proporção da imagem de origem. No cadastro, escolha Encaixar inteira ou Preencher / recortar, ajuste zoom/posição e, opcionalmente, remova margens transparentes. O novo elemento Logo inicia em 340×170 e mantém a proporção retangular 2:1 ao redimensionar; elementos antigos permanecem intactos até serem redimensionados ou padronizados. Ajustar a logo atual grava o novo enquadramento no cadastro, sem regenerar filtros existentes até salvar o mestre. O campo de texto de rede ausente fica visualmente vazio. O editor não substitui um editor gráfico vetorial profissional: texto não aceita degradê e formas rodam na base PNG. Um filtro precisa ter parte transparente, como já exigido pelo app.

## Uso na plataforma oficial
- **Studio Criativo** no menu do administrador: crie, organize e publique modelos mestres. Rascunhos não são distribuídos.
- O formulário de cadastro exige a logo PNG e permite informar três cores e dados opcionais. Os modelos publicados são copiados para cada nova empresa; filtros existentes vinculados e visíveis são regenerados ao salvar o mestre.
- A transparência da base PNG é verificada antes de publicar; se um cadastro sofrer interrupção, use **Clientes → Conferir geração**.
- No editor de desktop: Ctrl+C/V/X, Ctrl+D, Delete, Ctrl+Z/Y, Ctrl+S e setas (Shift acelera). Imagens PNG/JPEG/WebP podem ser importadas e coladas. A cópia de camadas é mantida na mesma aba.
- O ambiente /studio-demo continua independente: criações locais da demonstração não são importadas automaticamente.

### Ondas vetoriais
A aba **Ondas** oferece oito desenhos originais, para topo, rodapé e faixas flutuantes. Cada onda é uma camada redimensionável, rotacionável e espelhável. A cor base aceita preenchimento sólido ou degradê; as faixas de destaque/detalhe têm cor, opacidade e vínculo independentes (fixa, principal, secundária ou neutra). As áreas vazadas permanecem transparentes no PNG. As cópias resolvem todos os vínculos usando a identidade da empresa, da mesma forma que as demais formas.
