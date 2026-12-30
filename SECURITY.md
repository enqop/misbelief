# Security

## Report a problem

Please use [a private report on GitHub](https://github.com/enqop/misbelief/security/advisories/new), and not a public issue.

## What we believed, and what we do about it

This site teaches people to look for beliefs, so here are its own.

**"It is only your own code."** The code you write in a lab is compiled with `new Function`, in a worker. The worker has no access to the page, and we remove `fetch` and the other ways to the network before your code starts. After four seconds it is stopped. This is tidy, but it is not a wall: a determined script could find a way around it. It doesn't have to be one, because only you can put code there. Nothing in a link or in a file can. If you find a way to make the site run code that the visitor didn't write, that is a real vulnerability.

**"The page is static, so it is safe."** The built site has a content security policy that only allows its own scripts. It has no server, no accounts and no cookies. Progress is in your browser.

**"The terminal is mine."** `npm run lab check` runs your code in a process of its own, with Node's permission model: it can read this repository, and it can't write files or start programs. In Node 22 this model doesn't cover the network. Don't check code from strangers there.

**"It came from CISA."** The list of known exploited vulnerabilities is data from outside. The script checks its shape and React shows it as text.

**"We know what we are running."** Packages are pinned by a lockfile and installed without their scripts. Workflows use full commit hashes and have only the rights they need. No workflow has a secret.

**"We would notice."** We might not. That is why the address is above.
