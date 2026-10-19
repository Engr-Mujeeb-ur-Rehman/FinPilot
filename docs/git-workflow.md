# Git Collaboration Rules

1. Each contributor configures their **own GitHub account** and accepts collaborator invite.
2. Clone using HTTPS if SSH keys are not configured: `git clone https://github.com/Engr-Mujeeb-ur-Rehman/FinPilot.git` (only if repo exists and account has access).
3. `main` = approved stable version; `develop` = integration. `feature/p1-front-home`, `feature/p1-front-portfolio`, `feature/p1-backend-market`, etc. = isolated development.
4. At the start of each *shared phase*, assign independent files/tasks to both contributors. Avoid concurrent edits to same file.
5. Push feature branch and make PR to `develop`. Other teammate reviews and runs tests before merging.
6. Keep commits focused, e.g. `docs(p0): add API contracts`, `feat(mobile): implement home screen`.
7. Store training data/model binaries locally or in an approved storage approach; don't force large datasets into Git.
8. Never commit `.env`, `*.db`, keys, personal portfolio contents, `.expo/` artifacts or unlicensed scraped news.
9. Merge to `main` only on accepted integration milestones and tag demo version (`v0.1.0`).

## Suggested one-time commands (run on your own clone after team agrees)

```bash
git switch -c develop
git push -u origin develop
git switch -c feature/p0-doc-review
# edit docs, commit, push, open PR into develop
```

Do not run these commands inside this generated file bundle; this directory is a **starter artifact**, not an existing Git clone.
