# Starts Claude Code without permission prompts in the dev container, without VS Code (ADR 0001).
# Create the container once with "Reopen in Container", then close VS Code and run:
#   ./scripts/claude-unattended.ps1
# Arguments are passed on to Claude Code. Set CONTAINER_CLI to use docker or podman.
$ErrorActionPreference = 'Stop'

$cli = $env:CONTAINER_CLI ? $env:CONTAINER_CLI : 'wslc'
$repository = Split-Path $PSScriptRoot -Parent

$container = foreach ($id in & $cli container ls --all --quiet) {
    $details = (& $cli container inspect $id | ConvertFrom-Json)[0]
    $labels = $details.Config.Labels ?? $details.Labels
    if ($labels.'devcontainer.local_folder' -eq $repository) { $id }
}
if (@($container).Count -ne 1) {
    throw "Expected one dev container for $repository, found $(@($container).Count)."
}

& $cli container start $container | Out-Null
$workspace = "/workspaces/$(Split-Path $repository -Leaf)"
& $cli container exec -it -u node -w $workspace $container claude-unattended @args
exit $LASTEXITCODE
