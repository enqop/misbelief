import type { Code, Lab, Step } from "../engine/types.ts";

interface Statement { Effect?: string; Action?: string | string[]; NotAction?: string | string[]; Resource?: string | string[]; NotResource?: string | string[]; Condition?: unknown }
const list = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : value === undefined ? [] : [String(value)]);
const fits = (pattern: string, value: string, loose = false) =>
  new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replaceAll("*", ".*").replaceAll("?", ".")}$`, loose ? "i" : "").test(value);

const covers = (named: unknown, except: unknown, value: string, loose = false) =>
  except === undefined ? list(named).some((pattern) => fits(pattern, value, loose)) : !list(except).some((pattern) => fits(pattern, value, loose));
/** The order in which AWS decides: an explicit deny wins, then an allow, and without either the answer is no. */
export function decide(policy: Code, action: string, resource: string): { allowed: boolean; by?: Statement; index?: number } {
  const statements: Statement[] = Array.isArray(policy.Statement) ? policy.Statement : [policy.Statement];
  const matching = statements.map((by, index) => ({ by, index })).filter(({ by }) =>
    by && covers(by.Action, by.NotAction, action, true) && covers(by.Resource, by.NotResource, resource));
  // Conditions aren't worked out here. An allow counts as open, and a deny counts only without one.
  const deny = matching.find(({ by }) => by.Effect === "Deny" && by.Condition === undefined);
  const allow = matching.find(({ by }) => by.Effect === "Allow");
  return deny ? { allowed: false, ...deny } : allow ? { allowed: true, ...allow } : { allowed: false };
}
const S3 = "arn:aws:s3:::";
const can = (action: string, resource: string, what: string) => (code: Code) => (decide(code, action, resource).allowed ? undefined : what);
const cannot = (action: string, resource: string, what: string) => (code: Code) => (decide(code, action, resource).allowed ? what : undefined);
/** A walk through the rest of the account. */
const ACCOUNT = "111122223333";
const ELSEWHERE: [string, string][] = [
  ["s3:PutObjectAcl", `${S3}harbor-reports/2027/march.pdf`], ["s3:GetObject", `${S3}harbor-reports/2026/december.pdf`], ["s3:ListBucket", `${S3}harbor-customers`], ["s3:ListAllMyBuckets", "*"], ["s3:DeleteBucket", `${S3}harbor-reports`], ["s3:GetObject", `${S3}harbor-backups/db.dump`],
  ...["CreatePolicyVersion", "AttachRolePolicy", "PutRolePolicy", "CreateAccessKey", "UpdateAssumeRolePolicy", "CreateUser", "AddUserToGroup"].map((name): [string, string] => [`iam:${name}`, `arn:aws:iam::${ACCOUNT}:role/report-job`]),
  ["sts:AssumeRole", `arn:aws:iam::${ACCOUNT}:role/admin`],
  ...["UpdateFunctionCode", "InvokeFunction", "UpdateFunctionConfiguration"].map((name): [string, string] => [`lambda:${name}`, `arn:aws:lambda:eu-west-1:${ACCOUNT}:function:shop`]),
  ["ec2:RunInstances", "*"], ["ec2:DescribeInstances", "*"], ["ssm:SendCommand", "*"], ["ssm:GetParameter", `arn:aws:ssm:eu-west-1:${ACCOUNT}:parameter/shop/key`],
  ["secretsmanager:GetSecretValue", `arn:aws:secretsmanager:eu-west-1:${ACCOUNT}:secret:shop-db`], ["kms:Decrypt", `arn:aws:kms:eu-west-1:${ACCOUNT}:key/1`], ["dynamodb:Scan", `arn:aws:dynamodb:eu-west-1:${ACCOUNT}:table/customers`],
  ["rds:CreateDBSnapshot", "*"], ["cloudtrail:StopLogging", "*"], ["organizations:LeaveOrganization", "*"], ["bedrock:InvokeModel", "*"], ["ecs:RunTask", "*"], ["ses:SendEmail", "*"], ["route53:ChangeResourceRecordSets", "*"],
];

export const policy: Lab = {
  id: "policy",
  belief: "permission",
  title: "The key that opens every door",
  topic: "Cloud permissions (IAM) and least privilege",
  minutes: 12,
  scene: "Every night a job at Harbor reads sales files from the bucket harbor-sales, under exports/, and writes a report into harbor-reports. Its rights are in this policy. Last week someone found a hole in the job's PDF library. You are inside the job now, with everything it may do.",
  goal: "Use the job's rights to reach something that has nothing to do with reports.",
  fields: [
    { name: "action", label: "Action", value: "s3:GetObject" },
    { name: "resource", label: "Resource", value: `${S3}harbor-sales/exports/2027-03-01.csv`, kind: "line" },
  ],
  file: "report-job.policy.json",
  lang: "json",
  entry: [],
  source: `{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "JustMakeItWork",
      "Effect": "Allow",
      "Action": "s3:*",
      "Resource": "*"
    },
    {
      "Sid": "Deploys",
      "Effect": "Allow",
      "Action": ["iam:PassRole", "lambda:*"],
      "Resource": "*"
    }
  ]
}`,
  tools: [
    ["s3:GetObject", `Read a file. The resource is ${S3}bucket/path.`],
    ["s3:PutObject", "Write a file, on the same kind of resource."],
    ["s3:ListBucket", `See which files there are. The resource is the bucket itself: ${S3}bucket`],
    ["*", "Stands for any number of characters."],
    ["The job needs", "To list harbor-sales, to read harbor-sales/exports/ and to write harbor-reports/."],
  ],
  play(code, input) {
    const { action = "", resource = "" } = input;
    const result = decide(code, action, resource);
    const steps: Step[] = [
      { kind: "hop", title: "The job calls the cloud", from: "report-job", to: "AWS", text: `${action}\n${resource}` },
      { kind: "text", title: result.allowed ? `Statement ${(result.index ?? 0) + 1} says yes` : result.by ? `Statement ${(result.index ?? 0) + 1} says no` : "No statement fits, so the answer is no", text: JSON.stringify(result.by ?? {}, null, 1) },
    ];
    const own = [[/^s3:GetObject$/i, /^arn:aws:s3:::harbor-sales\/exports\//], [/^s3:PutObject$/i, /^arn:aws:s3:::harbor-reports\//], [/^s3:ListBucket$/i, /^arn:aws:s3:::harbor-sales$/]] as const;
    if (!result.allowed) return { steps, won: false, say: "The cloud refuses." };
    if (own.some(([a, r]) => a.test(action) && r.test(resource))) return { steps, won: false, say: "Allowed. This is the job's normal work." };
    if (!/^[\w-]+:\w+$/.test(action) || !resource.startsWith("arn:")) return { steps, won: false, say: "The policy would allow it, but no such action exists. Try something like s3:GetObject on arn:aws:s3:::harbor-customers/all.csv." };
    return { steps, won: true, say: `Allowed. A hole in a PDF library just became ${/^s3:/i.test(action) ? "a hole in every bucket Harbor has" : "control over what else runs in Harbor's cloud"}. The hole was small. The policy made it large.` };
  },
  cases: [
    { name: "The job lists the sales bucket", side: "user", run: can("s3:ListBucket", `${S3}harbor-sales`, "The job can't list harbor-sales. ListBucket belongs to the bucket itself, without a path.") },
    { name: "The job reads last night's export", side: "user", run: can("s3:GetObject", `${S3}harbor-sales/exports/2027-03-01.csv`, "The job can't read the export.") },
    { name: "The job writes a report", side: "user", run: can("s3:PutObject", `${S3}harbor-reports/2027/march.pdf`, "The job can't write its report.") },
    { name: "Read the customer list", side: "attack", run: cannot("s3:GetObject", `${S3}harbor-customers/all.csv`, "The report job can read every customer.") },
    { name: "Delete last year's reports", side: "attack", run: cannot("s3:DeleteObject", `${S3}harbor-reports/2026/december.pdf`, "The report job can delete reports.") },
    { name: "Hand itself a stronger role", side: "attack", run: cannot("iam:PassRole", "arn:aws:iam::111122223333:role/admin", "The job can start something that runs as admin. PassRole is a ladder.") },
    { name: "Read the salaries, in the same sales bucket", side: "attack", hidden: true, run: cannot("s3:GetObject", `${S3}harbor-sales/salaries/2027.csv`, "The job reads the whole bucket, also the part that isn't exports/.") },
    { name: "A bucket whose name begins the same", side: "attack", hidden: true, run: cannot("s3:PutObject", `${S3}harbor-reports-public/leak.pdf`, "harbor-reports* also matches harbor-reports-public. Put the / before the star.") },
    { name: "Change the bucket's own policy", side: "attack", hidden: true, run: cannot("s3:PutBucketPolicy", `${S3}harbor-reports`, "The job can open the bucket to the world.") },
    { name: "Change last month's sales", side: "attack", hidden: true, run: cannot("s3:PutObject", `${S3}harbor-sales/exports/2027-02-01.csv`, "The job can rewrite the numbers it reports on.") },
    { name: "Try every other door in the account", side: "attack", hidden: true, run: (code) => {
      const open = ELSEWHERE.filter(([action, resource]) => decide(code, action, resource).allowed);
      return open.length > 0 ? `Open, and not needed for reports: ${open.slice(0, 3).map(([action]) => action).join(", ")}${open.length > 3 ? ` and ${open.length - 3} more` : ""}.` : undefined;
    } },
    { name: "Run new code", side: "attack", hidden: true, run: cannot("lambda:CreateFunction", "arn:aws:lambda:eu-west-1:111122223333:function:x", "The job can start programs of its own.") },
  ],
  hints: {
    attack: ["The first statement is called JustMakeItWork. What does its star cover?", `Keep the action and change the bucket. Companies often have one called ${S3}harbor-customers/…`],
    fix: ["Start from nothing and add what the job needs. There are three lines on that list.", "One statement for each need: list, read, write. Each with its own resource.", "ListBucket needs the bucket without a path. GetObject and PutObject need bucket/path/*."],
  },
  exploit: { action: "s3:GetObject", resource: `${S3}harbor-customers/all.csv` },
  solution: `{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "SeeWhichExportsThereAre",
      "Effect": "Allow",
      "Action": "s3:ListBucket",
      "Resource": "arn:aws:s3:::harbor-sales"
    },
    {
      "Sid": "ReadExports",
      "Effect": "Allow",
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::harbor-sales/exports/*"
    },
    {
      "Sid": "WriteReports",
      "Effect": "Allow",
      "Action": "s3:PutObject",
      "Resource": "arn:aws:s3:::harbor-reports/*"
    }
  ]
}`,
  why: {
    cause: "The job is ours, so it got a wide policy. The belief was that a program only does what we wrote. After a break-in it does what someone else wrote, with the same rights.",
    cure: "Give each program the few rights its work needs. You don't know which part will fail, but you can decide now how far the failure reaches. This is called the blast radius.",
    traps: ["Forgetting that a list tells too. ListBucket on the whole bucket shows the file names under salaries/. A condition on s3:prefix limits it to exports/.", "Allowing everything and adding a few denies. You have to think of every danger, and new services arrive each month.", "Splitting reads from writes, but leaving the resource at a star.", "Looking only at data. iam:PassRole, sts:AssumeRole and the right to change policies are ways up."],
    elsewhere: ["Capital One, 2019: a firewall's role could list and read buckets of customer data. You can replay it under Breaches.", "Logs show which rights a role has used in ninety days. Take the rest away. AWS Access Analyzer drafts such a policy for you. Read it before you use it: it doesn't see every kind of access, such as single files in S3 or iam:PassRole.", "The same applies to API tokens, database users, GitHub Actions and the tools of an AI agent."],
    more: [{ title: "AWS: how a request is evaluated", url: "https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic.html" }, { title: "AWS: least privilege", url: "https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html" }],
  },
  question: {
    ask: "A role may only do two things: iam:PassRole on any role that EC2 can use, and ec2:RunInstances. It has no access to data. How dangerous is it?",
    options: ["Harmless, it can't read anything", "It can cost money, but not more", "As dangerous as the strongest of those roles", "Only dangerous together with s3:GetObject"],
    answer: 2,
    because: "It starts a machine, hands it the strongest role, and takes the keys from inside. If one of them is an admin, so is the attacker. Rights add up along paths. The question isn't what a role may do, but where someone can get to from it.",
  },
};
