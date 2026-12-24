# Repository

One git repository. Every [project](project.md#state.bindings.repository.repository) that binds it shares it.

A repository is a folder:

```
repository/<org>/<name>/
  record.md        where it is
```

It has no `state.json`, because nothing about it changes while tasks run.

## `record.md`

`repository create` writes it. It has no text below the frontmatter.

```markdown
---
version: 1
name: acme/api
address: git@github.com:acme/api.git
platform: github
---
```

| Property | Type | Meaning | Used by |
|---|---|---|---|
| <a id="version"></a>`version` | `1` | The version of the repository's format | Reading |
| <a id="name"></a>`name` | `<org>/<name>` | Its identity, unique in the store. It comes from the address, or from `--name`. A `local` repository gets `local/<folder>`, without `.git`. It never changes. | [Repository binding](project.md#state.bindings.repository.repository) |
| <a id="address"></a>`address` | git URL without a credential | Where git clones, fetches and pushes. `repository update` can change it to another address on the same platform. | Prepare, submit |
| <a id="platform"></a>`platform` | one of the [platforms](#platform) | Set by KanthorD from the address. It chooses the code that publishes and merges the work. | Submit, review |

### Platform

| Platform | Support |
|---|---|
| `github` | Supported |
| `local` | Supported. A repository on the disk of the machine. |
| `gitlab`, `bitbucket`, `aws`, `gcp`, `azure` | Incoming |

`repository create` refuses an address of an incoming platform, and an address whose platform it does not know.
