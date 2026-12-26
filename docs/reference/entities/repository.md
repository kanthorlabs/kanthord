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
template_branch: "{type}/{project}/{task}"
template_title: "{type}: {title}"
---
```

| Property | Type | Meaning | Used by |
|---|---|---|---|
| <a id="version"></a>`version` | `1` | The version of the repository's format | Reading |
| <a id="name"></a>`name` | `<org>/<name>` | Its identity, unique in the store. It comes from the address, or from `--name`. A `local` repository gets `local/<folder>`, without `.git`. It never changes. | [Repository binding](project.md#state.bindings.repository.repository) |
| <a id="address"></a>`address` | git URL without a credential | Where git clones, fetches and pushes. `repository update` can change it to another address on the same platform. | Prepare, submit |
| <a id="platform"></a>`platform` | one of the [platforms](#platform) | Set by KanthorD from the address. It chooses the code that publishes and merges the work. | Submit, review |
| <a id="template_branch"></a>`template_branch` | [template](#template) | The branch with the work of a task. Given to `repository create`, or `{type}/{project}/{task}`. `repository update` does not change it. | Prepare, submit |
| <a id="template_title"></a>`template_title` | [template](#template) | The subject of the commit and the title of the pull request of a task. Given to `repository create`, or `{type}: {title}`. `repository update` does not change it. | Submit |

### Platform

| Platform | Support |
|---|---|
| `github` | Supported |
| `local` | Supported. A repository on the disk of the machine. |
| `gitlab`, `bitbucket`, `aws`, `gcp`, `azure` | Incoming |

`repository create` refuses an address of an incoming platform, and an address whose platform it does not know.

### Template

A template is text with placeholders. KanthorD replaces each placeholder with a value of the task.

| Placeholder | Value | Allowed in |
|---|---|---|
| `{type}` | The [coding.type](task.md#coding.type) of the task | Both |
| `{project}` | The [name](project.md#name) of its project | Both |
| `{task}` | The [name](task.md#name) of the task | Both |
| `{title}` | The [title](task.md#title) of the task | `template_title` |

With the templates above, the task `password-reset-endpoint` of the project `account-recovery` gets the branch `feat/account-recovery/password-reset-endpoint` and the title `feat: Add the password reset endpoint`.

`repository create` refuses:

- a placeholder that is not allowed in that template
- a `template_branch` without `{project}` or without `{task}`, because two tasks could get the same branch
