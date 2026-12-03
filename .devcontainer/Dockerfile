FROM node:24-bookworm

# Orkeon Workshop — a Claude Code devcontainer dedicated to building, testing and shipping
# Orkeon agent teams (YAML, TypeScript, C#) and Orkeon tools in C#. Image name: orkeon-workshop.
# (The image labels, and Claude Code, come at the end of this file so that they never
# invalidate the cache of the layers below.)
#
# Provenance: a small part of this file (the base package list, a few ARG and ENV lines, the
# installation of git-delta and zsh) comes from the reference devcontainer of the Claude Code
# repository (https://github.com/anthropics/claude-code), (c) Anthropic PBC, all rights
# reserved. Those parts are not covered by the MIT licence of this project: see
# THIRD-PARTY-NOTICES.md at the root of the repository.

ARG GIT_DELTA_VERSION=0.18.2
ARG ZSH_IN_DOCKER_VERSION=1.2.0

# Install basic development tools and iptables/ipset
RUN apt-get update && apt-get install -y --no-install-recommends \
  less \
  git \
  procps \
  sudo \
  gosu \
  fzf \
  zsh \
  man-db \
  unzip \
  zstd \
  gnupg2 \
  gh \
  iptables \
  ipset \
  iproute2 \
  dnsutils \
  aggregate \
  jq \
  curl \
  wget \
  nano \
  vim \
  python3 \
  python3-pip \
  python3-venv \
  python3-dev \
  python3-yaml \
  build-essential \
  pkg-config \
  libssl-dev \
  ca-certificates \
  lsb-release \
  apt-transport-https \
  dos2unix \
  tmux \
  socat \
  && apt-get clean && rm -rf /var/lib/apt/lists/*

# Install Docker CLI from Debian repos
RUN apt-get update && apt-get install -y --no-install-recommends \
    docker.io \
  && apt-get clean && rm -rf /var/lib/apt/lists/*

# Bake Docker daemon config (overlay2, log rotation, BuildKit cache GC) to bound
# Docker-in-Docker disk usage. Only read in DinD mode; inert when mounting the host socket.
RUN mkdir -p /etc/docker
COPY daemon.json /etc/docker/daemon.json

# Use BuildKit for in-container builds so builder.gc actually governs the build cache.
# (The legacy builder is the default on docker.io 20.10 and is NOT covered by builder.gc.)
ENV DOCKER_BUILDKIT=1
ENV COMPOSE_DOCKER_CLI_BUILD=1

# Install Docker Compose v2 plugin
ARG DOCKER_COMPOSE_VERSION=v2.32.4
RUN ARCH="$(uname -m)" && \
  mkdir -p /usr/local/lib/docker/cli-plugins && \
  curl -fsSL "https://github.com/docker/compose/releases/download/${DOCKER_COMPOSE_VERSION}/docker-compose-linux-${ARCH}" \
    -o /usr/local/lib/docker/cli-plugins/docker-compose && \
  chmod +x /usr/local/lib/docker/cli-plugins/docker-compose

# Install .NET SDK
RUN wget https://packages.microsoft.com/config/debian/12/packages-microsoft-prod.deb -O packages-microsoft-prod.deb && \
  dpkg -i packages-microsoft-prod.deb && \
  rm packages-microsoft-prod.deb && \
  apt-get update && \
  apt-get install -y dotnet-sdk-10.0 && \
  dotnet workload update && \
  dotnet workload install wasm-tools && \
  apt-get clean && rm -rf /var/lib/apt/lists/*

# Install Java JRE (required by dotnet-sonarscanner)
RUN apt-get update && apt-get install -y --no-install-recommends \
    default-jre-headless \
  && apt-get clean && rm -rf /var/lib/apt/lists/*

# Install dotnet global tools
RUN DOTNET_TOOL_PATH="/usr/local/share/dotnet-tools" && \
  mkdir -p "$DOTNET_TOOL_PATH" && \
  dotnet tool install dotnet-sonarscanner --tool-path "$DOTNET_TOOL_PATH" && \
  dotnet tool install dotnet-stryker --tool-path "$DOTNET_TOOL_PATH" && \
  dotnet tool install dotnet-coverage --tool-path "$DOTNET_TOOL_PATH" && \
  dotnet tool install dotnet-reportgenerator-globaltool --tool-path "$DOTNET_TOOL_PATH"
ENV PATH="/usr/local/share/dotnet-tools:${PATH}"

# Install SonarScanner CLI
ARG SONAR_SCANNER_VERSION=8.0.1.6346
RUN ARCH="$(uname -m)" && \
  if [ "$ARCH" = "aarch64" ]; then SONAR_ARCH="linux-aarch64"; \
  else SONAR_ARCH="linux-x64"; fi && \
  curl -fsSL "https://binaries.sonarsource.com/Distribution/sonar-scanner-cli/sonar-scanner-cli-${SONAR_SCANNER_VERSION}-${SONAR_ARCH}.zip" -o /tmp/sonar-scanner.zip && \
  unzip -q /tmp/sonar-scanner.zip -d /opt && \
  mv /opt/sonar-scanner-${SONAR_SCANNER_VERSION}-${SONAR_ARCH} /opt/sonar-scanner && \
  rm /tmp/sonar-scanner.zip
ENV PATH="/opt/sonar-scanner/bin:${PATH}"

# Create symbolic link for python command
RUN ln -s /usr/bin/python3 /usr/bin/python

# Shell helpers that follow their upstream head on purpose (claude-usage, RTK, the npm globals except
# esbuild and ast-grep): nothing a team runs depends on them, and the build cache keeps the
# version of the first build until a build without cache (`--no-cache`, or the `no_cache` input
# of the image workflow) refreshes them.
# Install graphify (AST knowledge graph — cross-module queries, codebase navigation). Pinned, not its head:
# since 555fb90 (2026-11-18) it requires Python >= 3.11.5, and bookworm's is 3.11.2, so every build without
# cache failed; f4d660c (2026-11-17) is its last commit that installs here. Move it with the image's Python.
ARG GRAPHIFY_COMMIT=f4d660ccb104c1658946e958bdcddceee0ed9849
RUN pip install --break-system-packages "git+https://github.com/safishamsi/graphify.git@${GRAPHIFY_COMMIT}" && \
    graphify --version

# Install Rust toolchain
RUN apt-get update && apt-get install -y --no-install-recommends \
    rustc \
    cargo \
    rustfmt \
    rust-clippy \
  && apt-get clean && rm -rf /var/lib/apt/lists/*

# Install Cypress system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgtk2.0-0 \
    libgtk-3-0 \
    libgbm-dev \
    libnotify-dev \
    libnss3 \
    libxss1 \
    libasound2 \
    libxtst6 \
    xauth \
    xvfb \
  && apt-get clean && rm -rf /var/lib/apt/lists/*

# Install global npm packages
# esbuild: transpiler of Orkeon's .ork.ts crews, found on the PATH (version pinned by Orkeon)
# ast-grep: the syntax-tree outline and search `code-map.py` of the harness runs on (it reads the
# grammars of this version: pinned, like esbuild)
ARG ESBUILD_VERSION=0.25.12
ARG AST_GREP_VERSION=0.50.0
# vitest: the runner of the L1 unit level of the method (`orkeon-bench run --level L1` runs
# `npx vitest run tests/<slug>/unit`), pinned to the major the bench itself tests with (D95)
ARG VITEST_VERSION=4.1.11
ENV NPM_CONFIG_PREFIX=/usr/local/share/npm-global
ENV PATH=$PATH:/usr/local/share/npm-global/bin
RUN npm install -g \
  @stryker-mutator/core \
  @stryker-mutator/jest-runner \
  @stryker-mutator/mocha-runner \
  @stryker-mutator/vitest-runner \
  @stryker-mutator/typescript-checker \
  typescript \
  vitest@${VITEST_VERSION} \
  esbuild@${ESBUILD_VERSION} \
  @ast-grep/cli@${AST_GREP_VERSION} \
  cypress && \
  ast-grep --version

# (Claude Code is installed at the very end of this file.)

# Install claude-usage (no dependencies needed, uses only Python stdlib)
RUN git clone https://github.com/phuryn/claude-usage /usr/local/share/claude-usage && \
    echo '#!/bin/sh\ncd /usr/local/share/claude-usage && exec python3 cli.py dashboard --host 0.0.0.0 "$@"' > /usr/local/bin/claude-usage-dashboard && \
    chmod +x /usr/local/bin/claude-usage-dashboard

# Install RTK binary (init runs at runtime in entrypoint, as target user)
RUN curl -fsSL https://raw.githubusercontent.com/rtk-ai/rtk/refs/heads/master/install.sh | sh -s && \
    cp /root/.local/bin/rtk /usr/local/bin/ && \
    chmod +x /usr/local/bin/rtk

# Environment variables
ENV DEVCONTAINER=true
ENV DOCKER_API_VERSION=1.41
ENV SHELL=/bin/zsh
ENV EDITOR=nano
ENV VISUAL=nano
ENV RUST_BACKTRACE=1

# Ensure npm global dir is accessible
RUN mkdir -p /usr/local/share/npm-global

# Persist bash history (writable by node)
RUN mkdir -p /commandhistory && \
  touch /commandhistory/.bash_history && \
  chown -R node:node /commandhistory

# Create workspace and ensure node user ownership
# /worktrees: the mount point of the worktree volume the documented start commands mount
# (HARNESS_WORKTREE_ROOT, D85), made here for node so that a fresh named volume mounted on it starts
# with that owner.
RUN mkdir -p /workspace /home/node/.claude /worktrees && \
  chown -R node:node /workspace /home/node/.claude /worktrees
WORKDIR /workspace

# Install git-delta
RUN ARCH=$(dpkg --print-architecture) && \
  wget "https://github.com/dandavison/delta/releases/download/${GIT_DELTA_VERSION}/git-delta_${GIT_DELTA_VERSION}_${ARCH}.deb" && \
  dpkg -i "git-delta_${GIT_DELTA_VERSION}_${ARCH}.deb" && \
  rm "git-delta_${GIT_DELTA_VERSION}_${ARCH}.deb"

# Install zsh-in-docker for root
RUN sh -c "$(wget -O- https://github.com/deluan/zsh-in-docker/releases/download/v${ZSH_IN_DOCKER_VERSION}/zsh-in-docker.sh)" -- \
  -p git \
  -p fzf \
  -a "source /usr/share/doc/fzf/examples/key-bindings.zsh" \
  -a "source /usr/share/doc/fzf/examples/completion.zsh" \
  -a "export PROMPT_COMMAND='history -a' && export HISTFILE=/commandhistory/.bash_history" \
  -a 'export PATH="$HOME/.local/bin:$HOME/.dotnet/tools:/usr/local/share/dotnet-tools:$PATH"' \
  -a '[ -f ~/.sonar-token ] && source ~/.sonar-token' \
  -x

# Copy node user's zsh config from root
RUN cp /root/.zshrc /home/node/.zshrc && \
  sed -i 's|/root/|/home/node/|g' /home/node/.zshrc && \
  cp -r /root/.oh-my-zsh /home/node/.oh-my-zsh 2>/dev/null || true && \
  cp -r /root/.p10k.zsh /home/node/.p10k.zsh 2>/dev/null || true && \
  chown -R node:node /home/node

# Safety net: ensure node always has a .zshrc
RUN [ -f /home/node/.zshrc ] || (touch /home/node/.zshrc && chown node:node /home/node/.zshrc)

# Ensure npm global dir is writable by node
RUN chown -R node:node /usr/local/share/npm-global

# Install Ollama (official Linux bundle, CUDA runners included: the GPU is used when the
# container runs with --gpus=all). Pinned: with "latest" the build cache would silently
# freeze whatever version was current at the first build. The paths used by `node` are
# created here so that a volume mounted on the models directory gets the right owner.
ARG OLLAMA_VERSION=0.35.0
COPY --chmod=0755 install-ollama.sh /usr/local/bin/
RUN dos2unix -q /usr/local/bin/install-ollama.sh && \
  install-ollama.sh "${OLLAMA_VERSION}" && \
  ollama --version && \
  ! find /usr/local/lib/ollama -maxdepth 1 -type f \( -name '*.so*' -o -name 'llama-server' \) -exec ldd {} + | grep 'not found' && \
  mkdir -p /home/node/.ollama/models /home/node/.config && \
  touch /var/log/ollama.log && \
  chown -R node:node /home/node/.ollama /home/node/.config /var/log/ollama.log

# Orkeon (D110): by default the released version ORKEON_VERSION — the CLI published on nuget.org
# (dotnet tool `orkeon`, installed by orkeon-update.sh --channel release) and, cloned at the tag of
# that version, the packages nuget.org does not carry (Orkeon.Plugins, Orkeon.Hosting and their
# closure), packed into a local NuGet feed for the .NET templates: the version the workshop was
# checked on (image.yml pins the same). ORKEON_CHANNEL=source builds Orkeon from the sources of
# Orkeon/orkeon at ORKEON_SOURCE_REF instead — a branch, tag or commit — with no token, and packs the
# packages from the same checkout: a commit of main while a fix the workshop needs is in no release
# (D115), or a newer Orkeon to try; dev takes GitHub Packages, with the github_packages_token secret.
# One step, so that the clone and its build output never reach a layer. The build cache keeps the
# commit of the first build: give ORKEON_REFRESH a new value (the CI passes the commit it builds).
COPY --chmod=0755 orkeon-update.sh /usr/local/bin/
COPY csharp/scripts/build-orkeon-packages.sh csharp/scripts/orkeon-pack-helper.py /usr/local/share/orkeon-harness/csharp/scripts/
ARG ORKEON_CHANNEL=release
ARG ORKEON_SOURCE_REF=main
ARG ORKEON_VERSION=1.5.0
ARG ORKEON_REFRESH=
RUN --mount=type=secret,id=github_packages_token \
  dos2unix -q /usr/local/bin/orkeon-update.sh && \
  ln -sf orkeon-update.sh /usr/local/bin/orkeon-update && \
  find /usr/local/share/orkeon-harness/csharp/scripts -type f -exec dos2unix -q {} + 2>/dev/null; \
  chmod +x /usr/local/share/orkeon-harness/csharp/scripts/*.sh && \
  echo "Orkeon refresh: ${ORKEON_REFRESH:-none}" && \
  if [ "${ORKEON_CHANNEL}" = "source" ]; then \
    orkeon-update.sh --source "${ORKEON_SOURCE_REF}" --source-dir /tmp/orkeon-src/orkeon; \
  else \
    if [ "${ORKEON_CHANNEL}" = "release" ]; then orkeon-update.sh --channel release ${ORKEON_VERSION:+--version "${ORKEON_VERSION}"}; \
    else orkeon-update.sh --channel "${ORKEON_CHANNEL}"; fi; \
  fi && \
  (cd /tmp && orkeon --version && \
   orkeon doctor --json | jq -e '.[] | select(.check == "esbuild") | .status == "ok"' >/dev/null) && \
  ver="$(sed -n 's/^version=//p' /usr/local/share/orkeon/install-stamp)" && \
  if [ -d /tmp/orkeon-src/orkeon/.git ]; then \
    /usr/local/share/orkeon-harness/csharp/scripts/build-orkeon-packages.sh "${ver}" /usr/local/share/orkeon/packages /tmp/orkeon-src/orkeon; \
  else \
    /usr/local/share/orkeon-harness/csharp/scripts/build-orkeon-packages.sh "${ver%%.dev.*}" /usr/local/share/orkeon/packages; \
  fi && \
  rm -rf /tmp/.orkeon /root/.nuget /root/.local/share/NuGet /tmp/orkeon-src

# Orkeon Studio and Orkeon Code (D111), each at a pinned version, checked against its release.
#   - Studio lives in its own repository since Orkeon 1.0.0-rc.7 and publishes no package: its tag
#     is cloned, Orkeon.Studio.Core packed into the local feed (orkeon-studio-check reads the
#     workshop's teams with it) and its two terminal applications, orkeon-studio-config and
#     orkeon-studio-run, published (the desktop application is Windows-only). They start the `orkeon`
#     of the PATH and list the teams of the workshop (ORKEON_STUDIO_TEAMS_ROOT).
#   - Orkeon Code runs on orkeon-repl, which the dotnet tool does not carry: the REPL comes from the
#     release archive of Orkeon ORKEON_REPL_VERSION (the release ORKEON_VERSION unless given), and
#     Orkeon Code from its own release archive, by its own installer (install-orkeon-code.sh) — or,
#     with ORKEON_CODE_COMMIT, from an archive built from its sources at that commit (D115).
COPY --chmod=0755 install-orkeon-code.sh /usr/local/share/orkeon-harness/install-orkeon-code.sh
COPY csharp/scripts/build-orkeon-studio.sh /usr/local/share/orkeon-harness/csharp/scripts/build-orkeon-studio.sh
ARG ORKEON_STUDIO_VERSION=1.5.0
ARG ORKEON_CODE_VERSION=1.1.0
ARG ORKEON_CODE_COMMIT=
ARG ORKEON_REPL_VERSION=
RUN dos2unix -q /usr/local/share/orkeon-harness/install-orkeon-code.sh /usr/local/share/orkeon-harness/csharp/scripts/build-orkeon-studio.sh && \
  chmod +x /usr/local/share/orkeon-harness/csharp/scripts/build-orkeon-studio.sh && \
  /usr/local/share/orkeon-harness/csharp/scripts/build-orkeon-studio.sh "${ORKEON_STUDIO_VERSION}" \
    /usr/local/share/orkeon/packages /usr/local/share/orkeon-studio && \
  ln -sf /usr/local/share/orkeon-studio/bin/orkeon-studio-config /usr/local/bin/orkeon-studio-config && \
  ln -sf /usr/local/share/orkeon-studio/bin/orkeon-studio-run /usr/local/bin/orkeon-studio-run && \
  chmod -R a+rX /usr/local/share/orkeon-studio && \
  repl="${ORKEON_REPL_VERSION:-${ORKEON_VERSION}}" && \
  { [ -n "$repl" ] || { echo "ORKEON_REPL_VERSION (or ORKEON_VERSION) is required: the release whose orkeon-repl Orkeon Code runs on" >&2; exit 1; }; } && \
  /usr/local/share/orkeon-harness/install-orkeon-code.sh "$repl" "${ORKEON_CODE_VERSION}" ${ORKEON_CODE_COMMIT:+"${ORKEON_CODE_COMMIT}"} && \
  (cd /tmp && orkeon-studio-config --version && orkeon-studio-run --version && orkeon-code --version) && \
  rm -rf /root/.nuget /root/.local/share/NuGet /root/.orkeon-code /tmp/*
ENV ORKEON_STUDIO_TEAMS_ROOT=/workspace/teams

# .NET templates of the harness (Orkeon tool, plugin, crew host, plugin-aware runner) and the
# Studio check. The firewall does not let the container reach nuget.org: the packages they need are
# restored once here, into a cache shared by every session (NUGET_PACKAGES).
COPY csharp/ /usr/local/share/orkeon-harness/csharp/
# ORKEON_HARNESS_OFFLINE=1 switches the NuGet vulnerability audit of the templates off: it is
# the only part of a restore that still needs the network once the cache is warm.
ENV NUGET_PACKAGES=/usr/local/share/nuget-packages \
    ORKEON_HARNESS_OFFLINE=1
# Pre-warm the shared package cache with what every template needs, and ship the plugin-aware
# runner as a binary (publishing it is also what downloads the local-embeddings model into the
# cache; build-time network: nuget.org, huggingface.co), and orkeon-studio-check, which reads the
# workshop's teams with Orkeon Studio's own code. run.cmd keeps its CRLF line endings.
# The templates reference the Orkeon packages by $(OrkeonVersion): it becomes the version of
# the local feed, packed above; Orkeon.Studio.Core by $(OrkeonStudioVersion): the version of Studio.
RUN H=/usr/local/share/orkeon-harness/csharp; \
  find "$H" -type f \( -name '*.sh' -o -name '*.py' -o -name '*.md' -o -name '*.json' -o -name '*.config' -o -name '*.props' -o -name '*.cs' -o -name '*.csproj' -o -name '*.sln' -o -name '*.slnx' -o -name '*.yaml' -o -name '*.yml' -o -name '*.ts' -o -name '*.txt' -o -name '.editorconfig' -o -name '.gitignore' \) -exec dos2unix -q {} + 2>/dev/null; \
  find "$H" -type f -name '*.sh' -exec chmod +x {} + && \
  pv="$(sed -n 's/^version=//p' /usr/local/share/orkeon/packages/MANIFEST.txt)" && [ -n "$pv" ] && \
  sed -i "s|<OrkeonVersion>[^<]*</OrkeonVersion>|<OrkeonVersion>${pv}</OrkeonVersion>|" "$H"/Orkeon*/Directory.Packages.props && \
  sed -i "s|<OrkeonStudioVersion>[^<]*</OrkeonStudioVersion>|<OrkeonStudioVersion>${ORKEON_STUDIO_VERSION}</OrkeonStudioVersion>|" "$H"/OrkeonStudioCheck/Directory.Packages.props && \
  echo "templates use Orkeon $pv" && \
  mkdir -p "$NUGET_PACKAGES" && \
  for t in "$H"/Orkeon*/; do \
    rm -rf /tmp/template && cp -r "$t" /tmp/template && dotnet restore /tmp/template --nologo -v q || exit 1; \
  done && \
  rm -rf /tmp/template && cp -r "$H/OrkeonRunner" /tmp/template && \
  dotnet publish /tmp/template/src/OrkeonHarnessRun -c Release --use-current-runtime --self-contained false \
    -o /usr/local/lib/orkeon-harness-run --nologo -v q && \
  chmod -R a+rX /usr/local/lib/orkeon-harness-run && \
  ln -sf /usr/local/lib/orkeon-harness-run/orkeon-harness-run /usr/local/bin/orkeon-harness-run && \
  rm -rf /tmp/template && cp -r "$H/OrkeonStudioCheck" /tmp/template && \
  dotnet publish /tmp/template/src/OrkeonStudioCheck -c Release --use-current-runtime --self-contained false \
    -o /usr/local/lib/orkeon-studio-check --nologo -v q && \
  chmod -R a+rX /usr/local/lib/orkeon-studio-check && \
  ln -sf /usr/local/lib/orkeon-studio-check/orkeon-studio-check /usr/local/bin/orkeon-studio-check && \
  rm -rf /tmp/template /root/.local/share/NuGet && chown -R node:node "$NUGET_PACKAGES" && \
  cd /tmp && orkeon-harness-run --list-tools >/dev/null && orkeon-studio-check --help >/dev/null

# Self-check of the templates: every template restores, builds and passes its tests with
# nuget.org unreachable, and the runner loads the sample plugin end to end. HARNESS_VERIFY=0
# skips it (faster rebuilds while iterating on the image).
ARG HARNESS_VERIFY=1
RUN [ "$HARNESS_VERIFY" != "1" ] || { \
      /usr/local/share/orkeon-harness/csharp/scripts/verify-templates.sh --offline --smoke && \
      find "$NUGET_PACKAGES" ! -user node -exec chown node:node {} + && \
      rm -rf /tmp/* /root/.local/share/NuGet; }
# (Only what the check created is re-owned: a recursive chown would copy the whole cache into
# this layer.)

# orkeon-bench: the harness CLI (TypeScript). Built and tested at image build; the launcher is
# linked on the PATH.
COPY bench/ /usr/local/share/orkeon-bench/
RUN cd /usr/local/share/orkeon-bench && \
  find . -type f \( -name '*.sh' -o -name '*.json' -o -name '*.ts' -o -name '*.md' -o -name '*.cjs' -o -path './bin/*' \) -not -path './node_modules/*' -exec dos2unix -q {} + 2>/dev/null || true; \
  npm ci --no-audit --no-fund && npm run build && npm test && npm prune --omit=dev && \
  chmod +x bin/orkeon-bench && ln -sf /usr/local/share/orkeon-bench/bin/orkeon-bench /usr/local/bin/orkeon-bench && \
  orkeon-bench --version

# The workshop: where the harness is deployed, where Claude Code opens (`workshop`) and where
# Studio reads its team catalogue (teams/). The host's Orkeon folder is bind-mounted on
# /workspace (D26), the folder created above, where shells open (WORKDIR).
ENV ORKEON_WORKSHOP=/workspace
# Orkeon fa46bb5 (ADR-014) confines shell_command by default and fails closed without a backend; this image has no
# bwrap, and the container is the boundary. Orkeon's own images set the same opt-out: no runtime that leaves no
# /.dockerenv can turn every shell_command into an error (V-43).
ENV Orkeon__Tools__Shell__Confinement__Mode=None

# Ollama runtime defaults, read by init-orkeon.sh (OLLAMA_MODE: local | host | off).
# Never name such variables ORKEON_*: Orkeon loads every ORKEON_* variable into its
# own configuration and secret provider.
# The image names no local model (D76, 2026-10-13): the model to download is an option of the
# `docker run` that creates the container, `-e OLLAMA_DEFAULT_MODEL=<name>` (qwen3:8b, about 5 GB,
# in the examples). Without it init-orkeon.sh pulls nothing and writes no Orkeon settings file.
ENV OLLAMA_MODE=local
ENV NVIDIA_DRIVER_CAPABILITIES=compute,utility
# Context window of the local server. Orkeon does not send num_ctx, and below 24 GB of
# VRAM Ollama defaults to 4096 tokens, which an agent with tools overflows (the prompt is
# then truncated silently). 8192 is Orkeon's own default for local models and the most
# that keeps qwen3:8b, the example model, entirely on an 8 GB GPU. Raise it with -e on a larger GPU.
ENV OLLAMA_CONTEXT_LENGTH=8192

# Copy scripts and resources
COPY init-firewall.sh /usr/local/bin/
COPY entrypoint.sh /usr/local/bin/
COPY init-docker.sh /usr/local/bin/
COPY init-sonarqube.sh /usr/local/bin/
COPY setup-sonar-scripts.sh /usr/local/bin/
COPY clean-restore.sh /usr/local/bin/
COPY init-orkeon.sh /usr/local/bin/
COPY sync-harness.sh /usr/local/bin/
# orkeon-mcp: Orkeon's tools served to Claude Code over MCP, the server `orkeon` of a workshop's
# .mcp.json (D112). orkeon-code-run: one crew of Orkeon Code without its REPL, over `orkeon-code run` (D113, D115).
COPY orkeon-mcp.sh orkeon-code-run.sh /usr/local/bin/
# The `workshop` command (sourced by the shells further down); here, so that the harness evals
# below, which try it against a stand-in for claude, find it.
COPY workshop.sh /usr/local/share/orkeon-harness/workshop.sh
# Manifest of the skills the pre-harness images deployed into <workspace>/.claude/skills:
# sync-harness.sh uses it to retire them from existing workspaces.
COPY skills-legacy.manifest /usr/local/share/claude-skills.legacy-manifest
COPY docker-compose.sonarqube.yml /usr/local/share/sonarqube/
COPY sonar-analyze.sh /usr/local/share/sonarqube/
COPY SONARQUBE.md /usr/local/share/sonarqube/
# The harness: .claude (skills, agents, rules, hooks, templates, settings), references, library
# seeds, example teams and the evals. sync-harness.sh deploys it into the workshop at start.
COPY harness/ /usr/local/share/claude-harness/
# The hooks run from this copy, on the container's own disk (B5): every hook command of
# settings.json reads claude/hooks/hook-run.sh from HARNESS_HOOKS_DIR, which runs the hook from
# there. A workshop on a 9p mount (a WSL2 Windows disk) fails reads at random, and a guard bash
# cannot read (exit 126) used to let the call through.
ENV HARNESS_HOOKS_DIR=/usr/local/share/claude-harness/claude/hooks
# cc-usage (lot 11, D53): the composition of one session's context - `(startup)`, each tool, the
# replayed output - read by /token-usage of the harness's usage pack; it complements claude-usage,
# which aggregates per day, model and project. Before the evals, which run its tests.
COPY cc-usage/ /usr/local/share/cc-usage/

# Fix Windows CRLF line endings
RUN dos2unix /usr/local/bin/*.sh \
             /usr/local/share/sonarqube/*.sh \
             /usr/local/share/sonarqube/*.yml \
             /usr/local/share/sonarqube/*.md \
             /etc/docker/daemon.json 2>/dev/null || true
RUN find /usr/local/share/claude-harness -type f \( -name '*.md' -o -name '*.json' -o -name '*.sh' -o -name '*.py' -o -name '*.yaml' -o -name '*.yml' -o -name '*.ts' -o -name '*.txt' \) -exec dos2unix -q {} + 2>/dev/null || true
RUN chmod +x /usr/local/bin/init-firewall.sh \
             /usr/local/bin/entrypoint.sh \
             /usr/local/bin/init-docker.sh \
             /usr/local/bin/init-sonarqube.sh \
             /usr/local/bin/setup-sonar-scripts.sh \
             /usr/local/bin/clean-restore.sh \
             /usr/local/bin/init-orkeon.sh \
             /usr/local/bin/sync-harness.sh \
             /usr/local/bin/orkeon-mcp.sh \
             /usr/local/bin/orkeon-code-run.sh \
             /usr/local/share/sonarqube/sonar-analyze.sh \
             /usr/local/bin/claude-usage-dashboard && \
    ln -sf setup-sonar-scripts.sh /usr/local/bin/setup-sonar-scripts && \
    ln -sf orkeon-mcp.sh /usr/local/bin/orkeon-mcp && \
    ln -sf orkeon-code-run.sh /usr/local/bin/orkeon-code-run && \
    printf '#!/bin/sh\nexec python3 /usr/local/share/cc-usage/cc-usage.py "$@"\n' > /usr/local/bin/cc-usage && \
    chmod 755 /usr/local/bin/cc-usage /usr/local/share/cc-usage/cc-usage.py && \
    ln -sf /usr/local/share/claude-harness/claude/skills/workshop-profile/scripts/workshop-profile.py /usr/local/bin/workshop-profile && \
    find /usr/local/share/claude-harness -type f \( -name '*.sh' -o -name '*.py' \) -exec chmod +x {} +

# The hooks and scripts of the harness are checked at build: a hook that emits the wrong bytes
# must not reach a workshop, and every tool a case needs is here, so a skipped case fails too
# (HARNESS_EVALS_STRICT=1). Then the manifest (path + hash) that sync-harness.sh compares at
# container start with what it deployed last time.
RUN HARNESS_EVALS_STRICT=1 bash /usr/local/share/claude-harness/evals/run.sh && \
    /usr/local/bin/sync-harness.sh --write-manifest /usr/local/share/claude-harness /usr/local/share/claude-harness.manifest

# Add node user to docker group and grant passwordless sudo
RUN groupadd -f docker && usermod -aG docker node \
  && echo "node ALL=(ALL) NOPASSWD:ALL" > /etc/sudoers.d/node \
  && chmod 0440 /etc/sudoers.d/node

# Pre-create dockerd log file
RUN touch /var/log/dockerd.log && chmod 666 /var/log/dockerd.log

# `workshop`: opens Claude Code in the workshop, with --dangerously-skip-permissions and
# --teammate-mode in-process unless WORKSHOP_SKIP_PERMISSIONS or WORKSHOP_TEAMMATE_MODE say
# otherwise (workshop.sh, copied above for the evals). The shells source it: the line is added to
# their start-up files here rather than in the zsh setup above, so that the layers in between keep
# their build cache. The build fails if bash or zsh does not read the file, or if the shell `node`
# opens does not end up with the function.
RUN chmod 0644 /usr/local/share/orkeon-harness/workshop.sh && \
    for rc in /root/.zshrc /home/node/.zshrc /etc/bash.bashrc; do \
      printf '\n# Open Claude Code in the Orkeon workshop (installing it first when the container has none)\n. /usr/local/share/orkeon-harness/workshop.sh\n' >> "$rc"; \
    done && \
    for sh in bash zsh; do \
      "$sh" -c '. /usr/local/share/orkeon-harness/workshop.sh && command -v workshop >/dev/null' || { echo "workshop.sh does not define workshop in $sh" >&2; exit 1; }; \
    done && \
    su node -s /bin/zsh -c 'source ~/.zshrc >/dev/null 2>&1; whence -w workshop' | grep -q ': function$' && \
    printf '%s\n' \
      '# Login shells rebuild PATH from /etc/profile: put back what the image added to it' \
      '# (claude, esbuild, the dotnet tools, sonar-scanner).' \
      'for d in /usr/local/share/npm-global/bin /usr/local/share/dotnet-tools /opt/sonar-scanner/bin; do' \
      '  case ":$PATH:" in *":$d:"*) ;; *) PATH="$PATH:$d" ;; esac' \
      'done' \
      'export PATH' > /etc/profile.d/orkeon-harness-path.sh

# The locale the zsh profile asks for. zsh-in-docker writes `export LC_ALL='en_US.UTF-8'` into
# .zshrc, and the base image only has C, C.utf8 and POSIX: every bash started from that profile -
# each command Claude Code runs - then opened with `bash: warning: setlocale: LC_ALL: cannot
# change locale (en_US.UTF-8)`. Generated here rather than with the packages above so that
# the layers in between keep their build cache; the last line fails the build if the warning is back.
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends locales && \
    sed -i 's/^# *en_US.UTF-8 UTF-8/en_US.UTF-8 UTF-8/' /etc/locale.gen && locale-gen && \
    rm -rf /var/lib/apt/lists/* && \
    w=$(su node -s /bin/zsh -c 'source ~/.zshrc >/dev/null 2>&1; bash -c true' 2>&1) && [ -z "$w" ]

# gh, the GitHub CLI: the latest release at build time, from GitHub's own apt repository (Debian's
# bookworm package, installed with the base tools above, is 2.23.0 of 2023: it is replaced here, and
# left in that list so that the layers in between keep their build cache). The repository's package
# index names one version, the latest: added first, it is the cache key of this layer - a new gh
# release rebuilds this layer and what follows, locally and in the CI alike, and nothing changes
# otherwise. The last line fails the build when the gh installed is not the version of that index.
ADD https://cli.github.com/packages/dists/stable/main/binary-amd64/Packages /tmp/gh-release
RUN install -d -m 0755 /etc/apt/keyrings && \
    curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg \
      -o /etc/apt/keyrings/githubcli-archive-keyring.gpg && \
    chmod go+r /etc/apt/keyrings/githubcli-archive-keyring.gpg && \
    echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" \
      > /etc/apt/sources.list.d/github-cli.list && \
    apt-get update -qq && apt-get install -y -qq --no-install-recommends gh && \
    apt-get clean && rm -rf /var/lib/apt/lists/* && \
    want=$(sed -n 's/^Version: *//p' /tmp/gh-release) && rm -f /tmp/gh-release && \
    gh --version | head -n 1 && gh --version | grep -q "gh version $want "

# Claude Code, last: changing its version, or this script, rebuilds only what follows. It is
# Anthropic's proprietary software, and the image does not carry it: CLAUDE_CODE_VERSION=none, the
# default, leaves it out - the published image and a local build alike (D60) - and the container
# installs it when it first starts (init-claude-code.sh, called by the entrypoint and by the
# devcontainer configurations). With "none" the build checks that the image really carries no copy
# of it. A version ("latest", "2.1.296") puts it in the image at build time: the devcontainer.json
# files of this repository build that way.
COPY --chmod=0755 init-claude-code.sh /usr/local/bin/
ARG CLAUDE_CODE_VERSION=none
RUN dos2unix -q /usr/local/bin/init-claude-code.sh && \
    if [ "$CLAUDE_CODE_VERSION" = "none" ]; then \
      ! command -v claude >/dev/null 2>&1 && \
      [ -z "$(find /usr/local /opt /home/node /root -path '*/@anthropic-ai/claude-code*' -print -quit 2>/dev/null)" ]; \
    else \
      /usr/local/bin/init-claude-code.sh --strict; \
    fi

# Nothing the build left in /tmp travels into the image, and Orkeon's sandbox root is usable by
# every user: Orkeon creates /tmp/orkeon-sandbox/<pid>-<stamp> at each run, and a root-owned
# parent (left by a check run as root during the build, or by a later `sudo orkeon`) would make
# every run of `node` abort with "Access to the path is denied".
RUN rm -rf /tmp/* /tmp/.[!.]* 2>/dev/null; \
    mkdir -p /tmp/orkeon-sandbox && chmod 1777 /tmp/orkeon-sandbox && \
    find /usr/local/lib/orkeon-harness-run /usr/local/lib/orkeon-studio-check ! -perm -o=r -exec chmod a+rX {} + && \
    su node -s /bin/sh -c 'cd /tmp && orkeon run --list-tools >/dev/null && orkeon-harness-run --list-tools >/dev/null && orkeon-studio-check --help >/dev/null && orkeon-studio-config --version >/dev/null && orkeon-code --version >/dev/null && orkeon-code-run --list >/dev/null && orkeon-mcp --print-tools >/dev/null' && \
    { rm -rf /tmp/orkeon-sandbox/* 2>/dev/null; true; }
# (The runner and the Studio check are published by root: anything they left unreadable for
# others is opened here, and the CLIs are run once as node - the user every session runs as - so
# that a permission problem fails the build instead of the first team.)

LABEL org.opencontainers.image.title="orkeon-workshop" \
      org.opencontainers.image.description="Claude Code harness for Orkeon agent teams"

# The time zone, last, so that it is no part of the cache key of the layers above (the CI builds
# with Etc/UTC; `-e TZ=…` on `docker run` sets it at run time as well).
ARG TZ
ENV TZ="$TZ"

# Entrypoint
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
CMD ["/bin/zsh"]