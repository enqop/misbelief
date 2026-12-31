import type { BeliefId } from "../engine/types.ts";

export interface Moment { when: string; text: string; belief?: BeliefId }
/** `stops` is the number of the moment that would not have happened. Null: it would have changed nothing here. */
export interface Control { name: string; stops: number | null; because: string }
export interface Breach {
  id: string; name: string; year: number; line: string; cost: string;
  moments: Moment[]; controls: Control[]; lesson: string; sources: { title: string; url: string }[];
}

/** What would have happened with one more control is a judgement. The facts are in the moments, with their sources. */
export const breaches: Breach[] = [
  {
    id: "1password", name: "1Password", year: 2026,
    line: "A job interview ends in production.",
    cost: "Names, email addresses, sign-in data and some recovery tokens of customers in the US environment. No evidence that vaults were touched.",
    moments: [
      { when: "Early November", text: "A recruiter writes to a developer on LinkedIn about a backend job at a European fintech." },
      { when: "14 November", text: "For the live coding challenge, the developer downloads a repository to a personal computer and runs it. It contains the attacker's program.", belief: "supply" },
      { when: "Later", text: "The attacker uses an SSH connection that was already open, and reaches the developer's work computer. It had only part of the usual security tools.", belief: "inside" },
      { when: "Until 17 November", text: "They take the token of the GitHub command line tool, copy private repositories, and print the secrets of the build system into workflow logs. Among them are three private keys of GitHub Apps.", belief: "secrecy" },
      { when: "19 November", text: "Merging code needs a review. Pushing a release tag doesn't. The attacker tags code that nobody has read, and the pipeline puts it into production.", belief: "permission" },
      { when: "The next 24 minutes", text: "The new code copies rows of the database into a bucket and hands out signed download links. The files leave through the company's own delivery network." },
    ],
    controls: [
      { name: "Release tags need a second person, like merges do", stops: 4, because: "The code stays code. The attacker has read a lot, but nothing of theirs runs in production." },
      { name: "The work account can only be reached from managed computers", stops: 2, because: "The program sits on a private computer, and there is no open line to work." },
      { name: "Revoke the GitHub token as soon as the alarm rings", stops: null, because: "They did, on the 19th, and by then the data had left. The token had been in use since the 17th. Two days earlier it could have mattered." },
      { name: "Stronger encryption of vaults", stops: null, because: "The vaults were never the target of this path. Their encryption held. What leaked lay beside them." },
    ],
    lesson: "Every rule for merging code is worth as much as the rule for the other door into production. Find all the doors, then lock the weakest.",
    sources: [
      { title: "1Password: technical analysis", url: "https://1password.com/blog/security-incident-technical-analysis-nov-2026" },
      { title: "1Password: root cause", url: "https://1password.com/blog/security-incident-root-cause-remediation-nov-2026" },
      { title: "BleepingComputer", url: "https://www.bleepingcomputer.com/news/security/1password-links-november-security-breach-to-fake-job-interview/" },
    ],
  },
  {
    id: "tanstack", name: "TanStack", year: 2026,
    line: "A pull request that nobody merged publishes 84 versions.",
    cost: "84 malicious versions of 42 packages in six minutes. The worm went on to packages of other projects.",
    moments: [
      { when: "10 May", text: "The attacker forks TanStack Router under another name, and prepares a commit in it." },
      { when: "11 May, about 10:49", text: "They open a pull request. A workflow of the type pull_request_target checks out the fork's code and builds it.", belief: "supply" },
      { when: "11:11 to 11:31", text: "The build writes a poisoned entry into the cache of the main repository. Then the pull request is emptied and closed.", belief: "supply" },
      { when: "About 19:15", text: "A release is run again, and a minute later a maintainer merges something else. Both runs restore the cache with the attacker's files in it.", belief: "inside" },
      { when: "19:20 to 19:26", text: "The program reads the job's identity token out of the runner's memory and publishes to npm by itself. No password was stolen. The provenance is genuine. On the computers that install it, the worm looks for more tokens.", belief: "identity" },
      { when: "19:46", text: "Someone from outside reports it. The project had no alarm for its own releases.", belief: "notice" },
    ],
    controls: [
      { name: "Use pull_request for code from forks", stops: 2, because: "The fork's code runs with empty hands. It can't write to the cache of the main branch." },
      { name: "Releases never restore a cache", stops: 3, because: "The poison lies in the cache, and nobody drinks it." },
      { name: "Replace the npm password with trusted publishing", stops: null, because: "They had done that. The attacker didn't need a password. They were already inside the job that npm trusts." },
      { name: "Sign every release with provenance", stops: null, because: "The provenance was valid. It proved that the release came from the real workflow, and it did." },
    ],
    lesson: "Trust moved from a password to a workflow. Then the workflow is what you have to defend: what it runs, what it restores, and who can start it.",
    sources: [
      { title: "TanStack: postmortem", url: "https://tanstack.com/blog/npm-supply-chain-compromise-postmortem" },
      { title: "Snyk: analysis", url: "https://snyk.io/blog/tanstack-npm-packages-compromised" },
    ],
  },
  {
    id: "echoleak", name: "EchoLeak", year: 2025,
    line: "One mail, no click, and the assistant tells everything it knows.",
    cost: "Found by researchers and repaired. Microsoft saw no sign that anyone used it.",
    moments: [
      { when: "Step 1", text: "The attacker sends an ordinary business mail. It contains instructions for an assistant, written so that the filter against prompt injection takes them for text to a person.", belief: "data" },
      { when: "Step 2", text: "Later, the employee asks Copilot something about work. Copilot looks for useful documents, and the mail is among them. Now the stranger's words sit next to private ones.", belief: "data" },
      { when: "Step 3", text: "Copilot puts private details into an address, as it was told. Links are removed from answers, but not when they are written in Markdown's other style.", belief: "data" },
      { when: "Step 4", text: "The address belongs to a picture, so the employee's app opens it at once. Nobody has to click." },
      { when: "Step 5", text: "The page only allows pictures from trusted servers. A preview service of Teams is one of them, and it fetches any address for you. The details arrive at the attacker.", belief: "inside" },
    ],
    controls: [
      { name: "Mail from outside never joins private documents in one answer", stops: 1, because: "The instructions are read, but there is nothing private to pass on." },
      { name: "Answers can't load pictures", stops: 3, because: "The address appears on the screen and stays there. The attacker needs a click after all." },
      { name: "A better filter against prompt injection", stops: null, because: "It raises the effort. The mail had already been written to get past one filter, and the next one learns the same lesson." },
      { name: "Train people not to click links in strange mails", stops: null, because: "Nobody clicked. Nobody even had to open the mail." },
    ],
    lesson: "Private data, a stranger's words and a way out. Each is harmless alone. Whoever builds with a language model has to know where the three meet.",
    sources: [
      { title: "Paper: EchoLeak, the first real-world zero-click prompt injection", url: "https://arxiv.org/abs/2509.10540" },
      { title: "Simon Willison", url: "https://simonwillison.net/2025/Jun/11/echoleak/" },
    ],
  },
  {
    id: "change", name: "Change Healthcare", year: 2024,
    line: "One sign-in page without a second factor.",
    cost: "US pharmacies and hospitals couldn't bill for weeks. The company paid the ransom. The first quarter alone cost 872 million dollars. Data of about 192.7 million people was taken.",
    moments: [
      { when: "12 February", text: "Someone signs in to a Citrix portal of Change Healthcare. The name and password are real, and stolen. The portal doesn't ask for a second factor.", belief: "identity" },
      { when: "The next nine days", text: "From there they move through the network and copy data.", belief: "inside" },
      { when: "During those days", text: "Nobody stops them.", belief: "notice" },
      { when: "21 February", text: "They encrypt the systems. Claims and prescriptions across the country stop.", belief: "notice" },
      { when: "Later", text: "The chief executive decides to pay. Before the Senate he calls it one of the hardest decisions he ever had to make." },
    ],
    controls: [
      { name: "A second factor on every door to the outside", stops: 0, because: "The password is right, and it isn't enough. It was the company's own rule. One portal didn't follow it." },
      { name: "Walls between the portal and the core systems", stops: 1, because: "They are in, and see far less." },
      { name: "Longer passwords", stops: null, because: "The password was stolen, not guessed. Its length didn't matter." },
      { name: "Patch Citrix faster", stops: null, because: "No hole in Citrix was needed. They used the front door with a key." },
    ],
    lesson: "The rule existed. What was missing was a list of all the doors, and someone who checks that the rule is true for each.",
    sources: [
      { title: "TechTarget: breached via Citrix portal with no MFA", url: "https://www.techtarget.com/cybersecurity/news/366582824/Change-Healthcare-breached-via-Citrix-portal-with-no-MFA" },
      { title: "US health department: how many people", url: "https://www.hhs.gov/hipaa/for-professionals/special-topics/change-healthcare-cybersecurity-incident-frequently-asked-questions/index.html" },
      { title: "SecurityWeek: nine days in the network", url: "https://www.securityweek.com/unitedhealth-ceo-says-hackers-lurked-in-network-for-nine-days-before-ransomware-strike/" },
    ],
  },
  {
    id: "xz", name: "xz", year: 2024,
    line: "Someone was kind for two years.",
    cost: "Stopped just before it reached the stable versions of Linux. For whoever held the attacker's private key, it would have opened SSH on a large part of the world's servers.",
    moments: [
      { when: "From 2021", text: "Jia Tan starts to help with xz, a small compression library with one tired maintainer. The help is good.", belief: "identity" },
      { when: "In the years after", text: "Other accounts press the maintainer to hand over some of the work. They were probably invented for it. Jia Tan may now publish releases.", belief: "identity" },
      { when: "February 2024", text: "Version 5.6.0 is released. The hidden code lies in test files that look like broken archives. The line that starts it is only in the release archive, not in the public repository.", belief: "supply" },
      { when: "In some distributions", text: "OpenSSH doesn't use xz. But Debian, Fedora and others connect it to systemd, which does. When packages for them are built on ordinary 64-bit PCs, the hidden code wakes up, and ends up in the program that guards the door.", belief: "supply" },
      { when: "March 2024", text: "Andres Freund notices that his SSH logins take half a second longer, and doesn't let it go. On 29 March he publishes what he found.", belief: "notice" },
    ],
    controls: [
      { name: "Build from the repository, not from the release archive", stops: 2, because: "The line that starts the hidden code isn't in the repository. The test files are only test files." },
      { name: "OpenSSH isn't linked to what it doesn't need", stops: 3, because: "The code runs in some programs, but not in the one that opens the door." },
      { name: "Look for known vulnerabilities in packages", stops: null, because: "Nobody knew. A scanner looks for what has a number, and this one got its number at the end." },
      { name: "The co-maintainer reviews each change", stops: null, because: "The co-maintainer was Jia Tan." },
    ],
    lesson: "The whole world leaned on a hobby of one exhausted person. That is a security problem which no scanner reports.",
    sources: [
      { title: "Andres Freund's report", url: "https://www.openwall.com/lists/oss-security/2024/03/29/4" },
      { title: "Wikipedia: XZ Utils backdoor", url: "https://en.wikipedia.org/wiki/XZ_Utils_backdoor" },
    ],
  },
  {
    id: "cloudflare", name: "Cloudflare", year: 2023,
    line: "Four keys were forgotten. The walls held.",
    cost: "Pages of the internal wiki and bug tracker, and some source code. No customer data. More than 5,000 credentials were replaced to be sure.",
    moments: [
      { when: "18 October", text: "Okta, which handles sign-in for Cloudflare, is broken into. Cloudflare replaces the keys that leaked. All but four: one token and three accounts that were thought to be unused.", belief: "notice" },
      { when: "14 November", text: "The attacker tries the four keys. Some doors stay shut. One opens to a separate cloud account with nothing important in it." },
      { when: "15 November", text: "The token leads into the company's wiki and bug tracker, where one of the accounts is an administrator.", belief: "permission" },
      { when: "22 November", text: "They install a tool to stay, and look at 120 of almost 12,000 code repositories. They download 76, and Cloudflare treats those as stolen. They try to reach a server in a data center in São Paulo. It doesn't let them in.", belief: "inside" },
      { when: "23 November", text: "Security sees them, and they are out within a day.", belief: "notice" },
    ],
    controls: [
      { name: "A list of all keys, with who uses them", stops: 1, because: "\"Unused\" would have been a fact and not a guess, and the four would have been replaced too." },
      { name: "The bug tracker's helper account isn't an administrator", stops: 3, because: "They can read some pages, but not install anything." },
      { name: "Hardware keys for every employee", stops: null, because: "They had them, and they helped: people's accounts held. These four belonged to programs, and programs don't have fingers." },
      { name: "A bigger security team on Thanksgiving", stops: null, because: "They noticed within a day of the loud part. The keys had been open for a month before." },
    ],
    lesson: "This is what a good day looks like. Something always gets in. Because each inner door asked again, it stayed a story about a wiki and some source code.",
    sources: [{ title: "Cloudflare: Thanksgiving 2023 security incident", url: "https://blog.cloudflare.com/thanksgiving-2023-security-incident" }],
  },
  {
    id: "storm", name: "Storm-0558", year: 2023,
    line: "An old key for private mail opens the government's.",
    cost: "Mail of 22 organizations and about 500 people, among them the US Secretary of Commerce. About 60,000 mails from the State Department.",
    moments: [
      { when: "2016", text: "Microsoft makes a key that signs tokens for private accounts. It should have been retired in 2021.", belief: "secrecy" },
      { when: "2021", text: "Keys were replaced by hand. After that caused an outage, replacing them stopped. No alarm said that a key was old.", belief: "notice" },
      { when: "Unknown", text: "The attackers get the key. How, was never found out.", belief: "secrecy" },
      { when: "May 2023", text: "They sign tokens for government mail with the key for private mail. Exchange Online checks the signature, which is right. It doesn't check whether this key may sign for companies.", belief: "identity" },
      { when: "June 2023", text: "An analyst at the State Department sees an alarm they had written themselves and called Big Yellow Taxi. It uses a log that only customers with the most expensive licence could see.", belief: "notice" },
    ],
    controls: [
      { name: "Mail asks which accounts a key may sign for", stops: 3, because: "The signature is right and the key is wrong. The door stays shut." },
      { name: "Keys are replaced by a machine, every few weeks", stops: 3, because: "The stolen key is years out of date when they use it." },
      { name: "A second factor for the victims", stops: null, because: "A token means that all of this is already behind you. They never saw a sign-in page." },
      { name: "The victims change their passwords", stops: null, because: "No password was used." },
    ],
    lesson: "A valid signature says who signed. It doesn't say that they were allowed to. You met the same sentence in the lab with the token.",
    sources: [{ title: "Cyber Safety Review Board: full report", url: "https://www.cisa.gov/sites/default/files/2024-04/CSRB_Review_of_the_Summer_2023_MEO_Intrusion_Final_508c.pdf" }],
  },
  {
    id: "solarwinds", name: "SolarWinds", year: 2020,
    line: "The update was signed, and it came from them.",
    cost: "Up to 18,000 customers installed it. The attackers picked fewer than 100 of them, among them parts of the US government.",
    moments: [
      { when: "January 2019 or before", text: "Attackers get into SolarWinds. How is not certain." },
      { when: "October 2019", text: "They test whether they can slip code into the build of the Orion product. The test does nothing, and nobody notices.", belief: "supply" },
      { when: "From 20 February 2020", text: "They add the real code while Orion is being built, and take it out again in June. The source in the repository looks clean. SolarWinds signs the result, as always.", belief: "supply" },
      { when: "From March 2020", text: "Customers install the update, as they should. The code sleeps for up to two weeks, and then calls home in the style of Orion's own traffic.", belief: "identity" },
      { when: "In chosen networks", text: "Orion can see everything, because it watches everything. From there the attackers move on with real accounts.", belief: "permission" },
      { when: "December 2020", text: "FireEye finds out that it was robbed, looks for the reason, and tells the world.", belief: "notice" },
    ],
    controls: [
      { name: "Build twice, on separate machines, and compare", stops: 2, because: "The two results differ, and someone asks why." },
      { name: "The monitoring server may only talk to a short list of addresses", stops: 4, because: "The code is installed in thousands of places and can't call home from yours." },
      { name: "Only install signed updates", stops: null, because: "It was signed, with the right key, by the right company." },
      { name: "Install updates faster", stops: null, because: "The careful ones who updated at once were hit first. Updates are still right. This was the exception." },
    ],
    lesson: "A signature protects the way from the factory to you. It says nothing about the factory.",
    sources: [
      { title: "Mandiant: SUNBURST", url: "https://cloud.google.com/blog/topics/threat-intelligence/evasive-attacker-leverages-solarwinds-supply-chain-compromises-with-sunburst-backdoor" },
      { title: "SolarWinds: investigative update", url: "https://www.solarwinds.com/blog/an-investigative-update-of-the-cyberattack" },
    ],
  },
  {
    id: "capitalone", name: "Capital One", year: 2019,
    line: "The firewall was asked nicely.",
    cost: "Data of about 100 million people in the US and 6 million in Canada. A fine of 80 million dollars.",
    moments: [
      { when: "March 2019", text: "Someone finds a web application firewall in Capital One's cloud that is set up wrongly. According to later analyses, it could be made to send requests for a stranger.", belief: "inside" },
      { when: "Then", text: "The request goes to the address where a cloud machine learns its own passwords. The firewall passes on its keys.", belief: "inside" },
      { when: "Then", text: "The firewall's role may list and read storage with customer data. A firewall doesn't need that.", belief: "permission" },
      { when: "22 and 23 March", text: "Nearly 30 gigabytes of credit card applications are copied." },
      { when: "17 July", text: "A stranger sends an email: some of your data seems to be on GitHub. Until then nobody knew.", belief: "notice" },
    ],
    controls: [
      { name: "The metadata service asks for a token first (IMDSv2)", stops: 1, because: "A simple forwarded request gets no answer. AWS introduced this a few months later." },
      { name: "The firewall's role can't read storage", stops: 2, because: "They have the keys of a firewall, and can do what a firewall can do." },
      { name: "Encrypt the storage", stops: null, because: "The storage decrypts for whoever has the role. That is what the role is for." },
      { name: "A stronger password for the administrators", stops: null, because: "No person's password was involved." },
    ],
    lesson: "Three small things in a row: a server that fetches for strangers, a notebook that trusts whoever is near, and a role that was too wide. Any one of them, repaired, ends the story.",
    sources: [
      { title: "Krebs on Security", url: "https://krebsonsecurity.com/2019/07/capital-one-data-theft-impacts-106m-people/" },
      { title: "Capital One: facts about the incident", url: "https://www.capitalone.com/digital/facts2019/" },
      { title: "US Department of Justice: the indictment", url: "https://www.justice.gov/usao-wdwa/page/file/1405446/dl?inline" },
      { title: "OCC: the fine", url: "https://www.occ.gov/news-issuances/news-releases/2020/nr-occ-2020-101.html" },
    ],
  },
  {
    id: "equifax", name: "Equifax", year: 2017,
    line: "They knew. The note went out.",
    cost: "Names, birth dates and social security numbers of about 148 million people. You can't change those.",
    moments: [
      { when: "March 2017", text: "A hole in Apache Struts becomes public, with a repair. Attackers search for it within days. Equifax tells its staff to patch. But the mailing list is out of date, and the note never reaches those who run the system for disputes.", belief: "notice" },
      { when: "Mid-May", text: "Attackers use the hole. A text in the header of a request is run as code.", belief: "data" },
      { when: "Then", text: "On a server they find names and passwords for other databases, not encrypted.", belief: "secrecy" },
      { when: "Then", text: "The dispute system can reach dozens of databases that have nothing to do with it.", belief: "inside" },
      { when: "For 76 days", text: "About 9,000 queries. A device should look into the traffic, but its certificate ran out long before. The auditors of Congress say ten months, a House committee says nineteen. So it lets everything pass, unread.", belief: "notice" },
      { when: "End of July", text: "Someone renews the certificate. The device sees strange traffic at once." },
    ],
    controls: [
      { name: "Every system has an owner, and the list is complete", stops: 1, because: "The note reaches the person who runs the dispute system, and the hole is closed in March." },
      { name: "The dispute system can only reach its own database", stops: 3, because: "They are in, and find disputes. That is bad, and it isn't 148 million people." },
      { name: "An alarm when a certificate runs out", stops: 4, because: "The device keeps reading, and sees the first of the 9,000 queries." },
      { name: "Buy a better device to watch the traffic", stops: null, because: "The device was good. It was blind for the better part of a year or longer, and nobody checked whether it could see." },
    ],
    lesson: "Each of these jobs was somebody's. A control that nobody tests is a hope.",
    sources: [
      { title: "GAO-18-559: the investigation", url: "https://www.gao.gov/products/gao-18-559" },
      { title: "House Oversight Committee: the report", url: "https://oversight.house.gov/wp-content/uploads/2018/12/Equifax-Report.pdf" },
      { title: "SecurityWeek: 9,000 queries", url: "https://www.securityweek.com/attackers-made-9000-unauthorized-database-queries-equifax-hack-report/" },
    ],
  },
];
