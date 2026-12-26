# Ember Run

Ember Run is a calm, side-scrolling browser runner. You're a fox racing ahead of a wildfire, gathering rabbits along the way and leading them to the safety of a stream. Carry embers to burn firebreaks behind each refuge so they're still there when the fire passes.

**This repo is public development. It is not a game release yet.** You can run the game locally. A hosted version is planned for M30 — Ship the playable game ([roadmap](docs/ROADMAP.md)).

## Play it locally

```bash
npm ci        # Node.js 22.12+
npm run dev   # http://localhost:5173
```

Add `?seed=12345` to the URL to replay the same level. More URL options, test commands and tooling are covered in [CONTRIBUTING.md](CONTRIBUTING.md).

The title screen lists the controls. The full keyboard and touch table is in [docs/design/systems.md](docs/design/systems.md#30-controls).

## Documentation

| Read this | For |
| --- | --- |
| [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) | The design source of truth: idea, pillars, core loop. It links to the topic files in [docs/design/](docs/design/) |
| [docs/design/tech.md](docs/design/tech.md) | Technical architecture: layers, runtime flow, renderer fallback, testing, module map |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Milestone roadmap through M30 |
| [docs/ASSET_ROADMAP.md](docs/ASSET_ROADMAP.md) | Asset roadmap: models, textures and sounds |
| [docs/POLISH_ROADMAP.md](docs/POLISH_ROADMAP.md) | Polish track: small player-facing fixes, worked on polish days |
| [docs/README.md](docs/README.md) | Docs index, milestone log and how each milestone is documented |
| [docs/milestones/](docs/milestones/) | Per-milestone architecture, specs, decisions and QA reports |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Setup, commands, debugging, tests and pull requests |
| [AGENTS.md](AGENTS.md) | How AI agents run a milestone |

## License

The code is under the [MIT License](LICENSE). Any third-party or generated asset records its own source and licence in its manifest entry ([asset rules](docs/ASSET_ROADMAP.md)). Report security issues as described in [SECURITY.md](SECURITY.md).
