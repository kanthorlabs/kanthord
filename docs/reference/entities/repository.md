# Repository

One git repository. Every [project](project.md#state.bindings.repository.repository) that binds it shares it.

A repository is a folder:

```
repository/<org>/<name>/
  record.md        where it is
```

It has no `state.json`, because nothing about it changes while tasks run.

## `record.md`

`repository create` writes it, after git answered for the [address](#forms-of-an-address). It has no text below the frontmatter.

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
| <a id="name"></a>`name` | `<org>/<name>` | Its identity, unique in the store. It comes from the address, or from `--name`. A `local` repository gets `local/<folder>`, without `.git`. It is in lower case, and each of its two parts has letters, digits, `-`, `_` and `.`. A name from an address is put in lower case. A name from `--name` is taken as it is written: one with an upper-case letter is refused, and with `--name` no name is taken from the address. A part is never empty, `.` or `..`, because the name is also the path of the record. It never changes. | [Repository binding](project.md#state.bindings.repository.repository) |
| <a id="address"></a>`address` | git URL without a credential, in one of the [forms](#forms-of-an-address) | Where git clones, fetches and pushes. It is stored as it was given. | Prepare, submit |
| <a id="platform"></a>`platform` | one of the [platforms](#platform) | Set by KanthorD from the address. It chooses the code that publishes and merges the work. | Submit, review |
| <a id="template_branch"></a>`template_branch` | [template](#template) | The branch with the work of a task. Given to `repository create` with `--template-branch`, or `{type}/{project}/{task}`. The branch is made at the remote when the work is published, and no clone of a worker has it. Prepare only refuses a task whose branch the remote [already has](execution.md#error). | Prepare, submit |
| <a id="template_title"></a>`template_title` | [template](#template) | The subject of the commit and the title of the pull request of a task. Given to `repository create` with `--template-title`, or `{type}: {title}`. | Submit |

### Forms of an address

| Address | Platform | Name |
|---|---|---|
| `git@github.com:acme/api.git` | `github` | `acme/api` |
| `ssh://git@github.com/acme/api.git` | `github` | `acme/api` |
| `https://github.com/acme/api.git` | `github` | `acme/api` |
| `git@kanthorlabs.github.com:acme/api.git` | `github` | `acme/api` |
| `file:///srv/git/api.git` | `local` | `local/api` |

`.git` at the end is optional.

`repository create` refuses, as a wrong argument:

- a plain path, and every scheme except `ssh://`, `https://` and `file://`
- a credential: a password, or a user in an `https://` address
- a query, a `#`, a port, a space, a control character, a `\`, and a `-` at the start of the address or of the host
- a host with another character than a lower-case letter, a digit, `.`, `_` and `-`, or that starts with `.` or `-`. git decodes `%2F` in the host of an ssh address, so `git@evil.com%2F.github.com:acme/api` would end with `.github.com` and reach another host. An IP address, such as `192.168.1.5` or `[::1]`, has the form of a host, and its platform is unknown.
- a `file://` address with a host
- a path with an empty part, a `.` or a `..`, and an address that a URL parser would rewrite
- a GitHub address whose path is not `<org>/<name>`
- an ssh address with another user than `git`, or without a user, such as `bob@github.com:acme/api.git` and `ssh://github.com/acme/api.git`

**git verifies the address before the record is stored.** `repository create` runs `git ls-remote --heads <address>` once. No question of git or of ssh is answered, so a missing login is a refusal, at the latest after 30 seconds, when the call ends. An empty repository is valid. The machine needs git, and for a GitHub address the network and a login.

### Platform

| Platform | Support |
|---|---|
| `github` | Supported |
| `local` | Supported. A repository on the disk of the machine. |
| `gitlab`, `bitbucket`, `aws`, `gcp`, `azure` | Incoming |

The platform comes from the host of the address. It is `github` for `github.com`, and for every host that ends with `.github.com`, such as `kanthorlabs.github.com`.

- **Such a host is an alias** that a person with more than one account sets in the ssh config of the machine. KanthorD does not read that config. It gives the address to git as it is stored, and git must reach it.
- **The same holds for each platform.** `kanthorlabs.gitlab.com` is `gitlab`.
- **Every other host is unknown,** also `github.com.example.org` and `notgithub.com`.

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
- a `template_branch` that is no [branch name](#branch-name) when a word stands for each placeholder, such as `{project} {task}`
- a `template_branch` without a character between `{project}` and `{task}` that a [key](task.md#recordmd) cannot have, such as `{project}-{task}`. The project `a-b` with the task `c`, and the project `a` with the task `b-c`, would both get the branch `a-b-c`.
- a control character or a line end in a template

### Branch name

The name of a branch, as in [ref_base](project.md#state.bindings.repository.ref_base). It is refused when it:

- is empty, or has a space or a control character
- starts with `-` or ends with `.`
- has one of `..`, `@{`, `~`, `^`, `:`, `?`, `*`, `[` and `\`
- has a part between two `/` that is empty, starts with `.` or ends with `.lock`

## Output

With `--json`, a command prints a repository as one JSON object on one line. Its keys are the properties of [`record.md`](#recordmd), with the same names.

```json
{"version":1,"name":"acme/api","address":"git@github.com:acme/api.git","platform":"github","template_branch":"{type}/{project}/{task}","template_title":"{type}: {title}"}
```

- **`repository get` and `repository create`** print one object: the record as it is stored now.
- **`repository list`** prints one object on each line, sorted by name, and nothing when there is no repository. A record that cannot be read is a line with [`error`](../store.md#a-broken-record).
- **Without `--json`** the output is text for a person. Its words and its layout can change.
