# STRAND Lab website

`index.html` is the whole site. Every Monday, `update.py` looks for new papers, adds them, and the site republishes itself.

Live site: https://strand-lab-lsu.github.io/

To check for papers right away, open **Actions → Update and publish the site → Run workflow**. The run's summary lists what was added and what was left out.

## Change things
Edit a file on GitHub with the pencil button and commit. The site republishes in a few minutes.

| To change | Where |
|---|---|
| A paper that was missed | `config.json`: add its DOI to `always_include`, then run the workflow |
| A paper that should not be listed | Delete its line in `index.html`, and add its DOI to `never_include` in `config.json` |
| Journals where only editorials are listed | `config.json`: `editorials_only_from` |
| Which topics count as radiation work | `config.json`: `keywords` |
| When a co-author gets a nucleus | `config.json`: `new_collaborator_after` |
| A collaborator's name or institution | `index.html`: the `const co=` list |
| Past students | `index.html`: the `const alumni=` list |
| People: text, photos, links, new members | `people.js`; pictures go in the `photos` folder |
| Conferences, visits, awards, LinkedIn links and posts | `news.js` |
| Software and repository links | `code.js` |
| LSU logo | Official file: `logo/lsu-full-name-gold.png`. Do not edit, recolor or combine it with other logos |
| "Latest", projects | `index.html`: search for the text you see on the page |
| Colours | `index.html`: the first lines of the style section |

## Where papers come from
ORCID, Crossref and PubMed. Google Scholar has no official data feed. For the best coverage, keep both ORCID records up to date and public.
Preprints that are only on arXiv are not picked up; add those by hand.
