# Research landscape

[← Research lane](README.md) · Principal Researcher.

**Citations were recalled from memory on 2026-12-25 and none is verified yet.** Verify each (authors, year, venue, claim) before citing it, and mark it verified here.

## Threads this project touches

| Thread | Key work | Use it? | Verified |
| --- | --- | --- | --- |
| **Role-play multi-agent software development** | ChatDev (Qian et al., ACL 2024); MetaGPT (Hong et al., ICLR 2024) | **Use as the contrast.** They study Architect/PM/Engineer/QA role pipelines on small, short tasks with automatic metrics. Ember Run runs a similar pipeline on a long-horizon, human-directed, real project: that gap is the contribution | no |
| **Agents on real repositories** | SWE-bench (Jimenez et al., ICLR 2024); SWE-agent (Yang et al., NeurIPS 2024) | **Use** for framing; their unit is the single issue, ours is the milestone | no |
| **AI and developer productivity** | Peng et al. 2023 (Copilot controlled experiment, arXiv); Becker et al. 2025 (METR study: experienced open-source developers were slower with AI tools) | **Use for framing only.** With one owner and no control condition, this project can't make causal productivity claims | no |
| **How programmers work with AI** | Barke, James & Polikarpova, *Grounded Copilot*, OOPSLA 2023; Vaithilingam et al., CHI EA 2022 | **Use** for interaction framing; our unit is directing a team, not pair programming | no |
| **Design rationale and decision records** | Nygard 2011, Architecture Decision Records (blog); design-rationale literature | **Use** as the lens for the decision logs | no |
| **Autoethnography in HCI** | Rapp 2018, CHI (autoethnography in HCI) | **Use** as the methodological frame for owner-as-subject papers | no |
| **Characterization / golden tests** | Feathers 2004, *Working Effectively with Legacy Code* | **Use** as the frame for pinned tests guarding refactors (paper 3) | no |
| **Game testing** | Politowski, Petrillo & Guéhéneuc 2021, survey of video game testing | **Use** for the testing-architecture context | no |
| **Dynamic difficulty and directors** | Hunicke 2005 (case for dynamic difficulty adjustment); Booth 2009 (the Left 4 Dead AI Director, Valve); Chen 2007, *Flow in games*, CACM | **Use.** The fire "director" is a pressure director; paper 4 evaluates it | no |
| **Automated playtesting** | Holmgård et al., procedural personas via MCTS (IEEE Transactions on Games, 2018–19) | **Use** for scripted and persona agents over seeded runs | no |
| **Fire spread models** | Rothermel 1972 (USDA Forest Service surface fire spread model); Finney 1998 (FARSITE); cellular-automata wildfire models (e.g. Alexandridis et al. 2008) | **Use only as a qualitative reference** for which effects are right in direction (wind, slope, fuel moisture, crown fire, spotting, backburns). The game is plausible, not predictive; never claim physical accuracy | no |
| **Climate and disaster games; hope vs. fear** | Serious-games reviews on climate change; Ojala 2012 (hope and climate engagement) | **Use** for paper 5's framing of the calm, hopeful tone (no animal ever shown dying) | no |

## What can't be used, or only with care

| Source or claim | Why not | What to do instead |
| --- | --- | --- |
| **Causal claims** ("agents made this X× faster") | One owner, one project, no control | Describe; compare within the project (before and after an owner rule, early and late milestones) |
| **Proprietary telemetry** (any vendor's internal usage data) | Not the owner's to publish | Only the public repo, the owner's own records, and consented transcripts |
| **Agent transcripts as-is** | May contain private paths, tokens, personal notes | Owner-curated and redacted before analysis; consent recorded (RD5) |
| **An agent's self-assessment as evidence of quality** | The judge is the system being judged | Compare it with the owner's or cold players' judgments (paper 6) |
| **Informal playtest quotes as player data** | No protocol, consent or comparability | A fixed protocol from now on; consented sessions for any publication |
| **Player studies without an ethics path** | Most venues require consent and often ethics review | A university collaborator before M30 (RD7); until then scope to owner-only autoethnography |
| **Scientific claims about fire** | The model is tuned for readability, not prediction | "Teaches the direction of real effects", checked against references, nothing more |
