from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction

from datetime import date, timedelta
from decimal import Decimal

from organizations.models import Membership, Organization
from projects.models import Cycle, Epic, Project, WorkflowState
from issues.models import Comment, Issue, IssueRelation, Label, SavedView, TimeLog
from issues.services import IssueService

User = get_user_model()

S = Issue.Status
P = Issue.Priority

# ── Issues — Transformation and Solutions (TAS) ───────────────────────────────

ISSUES_TAS = [
    # Customer Migration epic (0-5)
    ('Build automated cloud migration assessment tool',          S.IN_PROGRESS, P.URGENT, 0, ['Feature'],             'Scan customer on-prem infra and auto-generate migration plan to E2E Cloud. Output: cost estimate, timeline, risk score.'),
    ('Customer onboarding pipeline — reduce time from 3d to 4h', S.IN_PROGRESS, P.HIGH,   1, ['Improvement'],         'Automate: account provisioning, VPC setup, IAM roles, initial quota allocation. Use Terraform + Ansible.'),
    ('Solution template library — GPU compute workloads',        S.TODO,        P.HIGH,   2, ['Feature'],             'Pre-built Terraform templates for AI/ML workloads: A30, A40, H100 clusters. Include auto-scaling policies.'),
    ('Fix customer migration stuck at VPC peering step',         S.IN_PROGRESS, P.URGENT, 0, ['Bug'],                 'VPC peering handshake times out for customers with CIDR /16. Root cause: route table not updated on accepter side.'),
    ('Professional services: cost optimisation report',          S.TODO,        P.MEDIUM, 3, ['Docs'],                'Monthly report for enterprise customers: idle resources, right-sizing recommendations, reserved instance opportunities.'),
    ('Automate DNS cutover during live migration',               S.BACKLOG,     P.MEDIUM, 4, ['Feature'],             'Zero-downtime DNS migration using weighted routing. Switch 10% → 50% → 100% traffic over 30 min window.'),
    # Solution Architecture epic (6-11)
    ('Document reference architecture: 3-tier web app on E2E',  S.DONE,        P.MEDIUM, 1, ['Docs'],                'LB → App tier (auto-scale) → DB (primary + replica). Includes networking diagram, cost breakdown, sizing guide.'),
    ('Build PoC: SAP HANA on A30 cluster',                      S.IN_PROGRESS, P.HIGH,   2, ['Feature'],             'Customer requirement. SAP HANA needs 512GB RAM minimum. Configure A30 cluster with NVMe local storage.'),
    ('Partner enablement: reseller onboarding portal',          S.TODO,        P.MEDIUM, 0, ['Feature'],             'Self-serve portal for resellers to provision customer accounts, set margins, view commission dashboard.'),
    ('GPU cluster deployment playbook — enterprise customers',  S.DONE,        P.HIGH,   3, ['Docs'],                'Step-by-step playbook: hardware selection, networking, storage, OS, driver install, benchmark validation.'),
    ('Customer health score dashboard',                         S.IN_PROGRESS, P.MEDIUM, 1, ['Feature'],             'Track: uptime, support tickets, resource utilisation, payment health, NPS score. Alert CSM when score drops.'),
    ('Migrate legacy MSSQL workload to E2E managed Postgres',   S.TODO,        P.HIGH,   2, ['Feature'],             'Schema conversion tool + data migration script. Handle stored procedures, triggers, linked servers.'),
    # Delivery epic (12-17)
    ('SLA tracking: auto-escalate breached tickets',            S.IN_PROGRESS, P.HIGH,   0, ['Feature', 'Urgent'],   'If P1 ticket not resolved in 4h, auto-escalate to on-call engineer + send Slack alert to leadership.'),
    ('Knowledge base: E2E Cloud vs AWS/GCP/Azure comparison',  S.DONE,        P.LOW,    4, ['Docs'],                'Side-by-side comparison: compute, storage, networking, pricing. Updated monthly. Used by sales and solutions teams.'),
    ('Automate customer environment teardown after PoC',        S.TODO,        P.MEDIUM, 5, ['Improvement'],         'After 30-day PoC, auto-generate cost report, send summary email, and deprovision all resources if not converted.'),
    ('Build sandbox environment for solution demos',            S.BACKLOG,     P.LOW,    3, ['Feature'],             'Pre-provisioned demo environment: 4×A30, 100TB storage, pre-loaded with sample ML workload. Reset daily.'),
    ('Reported: customer portal shows wrong billing currency',  S.TODO,        P.HIGH,   1, ['Bug'],                 'Enterprise customers on USD billing seeing INR amounts in portal. Currency conversion applied twice.'),
    ('Integration: Salesforce CRM sync for customer data',     S.BACKLOG,     P.MEDIUM, 2, ['Feature'],             'Bi-directional sync: account status, contract value, renewal date, support ticket count between Momentum and Salesforce.'),
]

# ── Issues — TIR (Technology Infrastructure & Reliability) ───────────────────

ISSUES_TIR = [
    # Infrastructure Reliability epic (0-5)
    ('Kubernetes cluster auto-scaling — nodes stuck at max',    S.IN_PROGRESS, P.URGENT, 0, ['Bug'],                 'Cluster autoscaler not removing underutilised nodes. 40 nodes idle. Root cause: PodDisruptionBudget misconfigured.'),
    ('Set up multi-region failover for API gateway',            S.TODO,        P.HIGH,   1, ['Feature'],             'Primary: Mumbai. Failover: Chennai. Health check every 30s. Failover SLA: < 60s. Use Route53 health checks.'),
    ('GPU node health monitoring — proactive alerts',           S.IN_PROGRESS, P.HIGH,   2, ['Feature'],             'Monitor: GPU utilisation, temperature, ECC errors, driver version. Alert if temp > 85°C or ECC errors > 0.'),
    ('Storage cluster replication lag > 10s — investigate',    S.IN_PROGRESS, P.URGENT, 0, ['Bug'],                 'Ceph replication lag spiking to 12-15s during business hours. Impacting durability SLA. Network bottleneck suspected.'),
    ('Implement chaos engineering practice — quarterly drills', S.TODO,        P.MEDIUM, 3, ['Improvement'],         'Quarterly chaos tests: kill random pod, drain a node, partition network. Measure MTTR. Use LitmusChaos.'),
    ('DR drill — full failover test to secondary region',       S.BACKLOG,     P.HIGH,   4, ['Improvement'],         'Simulate primary region failure. Validate: data replicated, DNS updated, services resumed in < 15 min.'),
    # Observability epic (6-11)
    ('Centralise logs — ELK stack for all services',           S.DONE,        P.HIGH,   1, ['Improvement'],         'Elasticsearch + Logstash + Kibana. Centralise: API logs, Nginx, Postgres, Redis, Celery workers. Retention: 30 days.'),
    ('Grafana dashboards: GPU cluster health',                  S.IN_PROGRESS, P.MEDIUM, 2, ['Feature'],             'Panels: GPU util%, VRAM usage, temperature, NVLink bandwidth, job queue depth, node availability. Per-cluster view.'),
    ('Alerting: PagerDuty integration for critical alerts',    S.DONE,        P.HIGH,   0, ['Improvement'],         'Route CRITICAL alerts to PagerDuty on-call. WARN → Slack. Route based on service ownership. Suppress during maintenance.'),
    ('SLO dashboards — error budget burn rate',                S.TODO,        P.MEDIUM, 3, ['Feature'],             'Track error budgets for: API availability (99.9%), compute uptime (99.5%), storage durability (99.99%).'),
    ('Distributed tracing — Jaeger for API requests',          S.BACKLOG,     P.MEDIUM, 1, ['Feature'],             'Trace end-to-end: client → LB → API → DB. Identify slow spans. Integrate with existing ELK stack.'),
    ('Runbook automation — auto-remediation scripts',          S.IN_PROGRESS, P.MEDIUM, 2, ['Improvement'],         'Auto-restart crashed pods. Auto-clear disk if > 90% full. Auto-scale RDS if CPU > 80% for 5 min.'),
    # Security & Compliance epic (12-17)
    ('SOC 2 Type II — complete evidence collection',           S.IN_PROGRESS, P.URGENT, 0, ['Improvement', 'Urgent'], 'Audit window: 6 months. In progress: access logs, change management, incident records. Gap: vendor management.'),
    ('Zero-trust network — implement BeyondCorp model',        S.TODO,        P.HIGH,   4, ['Feature'],             'All internal service access via identity-aware proxy. No VPN. Mutual TLS between all services.'),
    ('Rotate all production secrets — 90-day policy',          S.DONE,        P.HIGH,   1, ['Improvement'],         'Automated rotation for: DB passwords, API keys, SSL certs. Store in Vault. Rotate every 90 days.'),
    ('Pen test — schedule external security audit Q3',         S.BACKLOG,     P.MEDIUM, 3, ['Improvement'],         'External pen test firm. Scope: API, admin portal, network perimeter. Deliverable: findings report + remediation plan.'),
    ('VAPT report findings — 3 critical issues to fix',        S.IN_PROGRESS, P.URGENT, 2, ['Bug', 'Urgent'],       'Critical: (1) SSRF in webhook handler, (2) insecure direct object ref in billing API, (3) missing rate limit on OTP.'),
    ('Implement RBAC for internal admin tools',               S.TODO,        P.MEDIUM, 0, ['Feature'],             'Role-based access for: infra console, billing admin, customer data viewer. Principle of least privilege.'),
]

# ── Issues — My Account (Customer Portal) ─────────────────────────────────────

ISSUES_MAC = [
    # Billing & Invoicing epic (0-5)
    ('Invoice PDF generation broken for amounts > ₹10L',        S.IN_PROGRESS, P.URGENT, 0, ['Bug'],                 'WeasyPrint crashes on large invoice amounts. Number formatting issue with Indian numbering system (lakhs/crores).'),
    ('Add UPI payment option to billing portal',                S.TODO,        P.HIGH,   1, ['Feature'],             'Integrate Razorpay UPI. Support: PhonePe, GPay, Paytm. Auto-reconcile payment against outstanding invoice.'),
    ('GST invoice with HSN codes — compliance update',          S.IN_PROGRESS, P.URGENT, 0, ['Feature', 'Urgent'],   'GST council mandate: HSN code required on all invoices > ₹5L from April. Update invoice template + tax engine.'),
    ('Usage-based billing: real-time meter for GPU hours',      S.IN_PROGRESS, P.HIGH,   2, ['Feature'],             'Meter GPU usage per minute. Show real-time cost in portal. Send alert when spend crosses threshold set by customer.'),
    ('Credit note workflow — customer refund request',          S.TODO,        P.MEDIUM, 3, ['Feature'],             'Customer raises refund → CSM approves → finance issues credit note → auto-apply to next invoice.'),
    ('Scheduled invoice download fails for > 100 invoices',    S.DONE,        P.MEDIUM, 1, ['Bug'],                 'Fixed: added streaming response + chunked ZIP generation. Was timing out for customers with 2+ years of history.'),
    # Account Management epic (6-11)
    ('Self-serve resource quota increase request',              S.IN_PROGRESS, P.HIGH,   2, ['Feature'],             'Customer submits quota increase form → auto-approve up to 2× current quota → manual review for larger increases.'),
    ('Multi-user account: team member invite + RBAC',          S.DONE,        P.HIGH,   0, ['Feature'],             'Account owner can invite team members. Roles: Admin (full access), Developer (resources only), Viewer (read-only).'),
    ('API key management — rotation and audit log',            S.IN_PROGRESS, P.MEDIUM, 1, ['Improvement'],         'Generate, rotate, revoke API keys. Show: last used timestamp, IP, scopes. Alert on unused keys > 90 days.'),
    ('Account suspension: grace period + data retention',      S.TODO,        P.HIGH,   3, ['Feature'],             'On non-payment: 7-day grace → suspend (keep data) → 30 days → data deletion warning → 60 days → wipe.'),
    ('Support ticket portal — embed in My Account',            S.BACKLOG,     P.MEDIUM, 4, ['Feature'],             'Freshdesk widget embedded in portal. Pre-fill: account ID, resource IDs, recent activity. Reduce ticket resolution time.'),
    ('Two-factor authentication — enforce for admin roles',    S.DONE,        P.HIGH,   2, ['Feature'],             'TOTP via Google Authenticator. Mandatory for: account owner, admin role. Optional for developer/viewer.'),
    # Resource Management epic (12-17)
    ('Resource usage dashboard — real-time charts',            S.IN_PROGRESS, P.MEDIUM, 0, ['Feature'],             'Charts: CPU%, RAM%, storage IOPS, GPU util%, network in/out. Time ranges: 1h / 24h / 7d / 30d.'),
    ('One-click VM snapshot and restore',                       S.TODO,        P.MEDIUM, 1, ['Feature'],             'Manual snapshot from portal. Scheduled daily snapshots. Restore to new VM or in-place. Progress indicator.'),
    ('Cost allocation tags — split billing by project',        S.BACKLOG,     P.MEDIUM, 3, ['Feature'],             'Customer tags resources with project/department labels. Billing report broken down by tag. Export to CSV/Excel.'),
    ('Renewal reminder emails — 30/15/7 days before expiry',  S.DONE,        P.LOW,    4, ['Improvement'],         'Auto-send renewal reminders. Include: current plan, renewal date, outstanding balance, one-click renew link.'),
    ('Reported: dashboard shows 0 for GPU usage on new VMs',  S.IN_PROGRESS, P.HIGH,   2, ['Bug'],                 'New VMs show 0% GPU util in portal for first 15 min. Monitoring agent takes time to register. Show "initialising" state.'),
    ('Customer feedback widget — NPS survey post-ticket',     S.TODO,        P.LOW,    0, ['Feature'],             'After ticket resolved, send in-app NPS survey (0-10 rating + comment). Track score per CSM and product area.'),
]

COMMENTS = [
    # TAS issues
    (0,  'alice', 'Assessment tool MVP is live in staging. Scanned 3 customer environments — accuracy is 87% on cost estimates. Need to improve storage sizing logic.'),
    (0,  'bob',   'Storage sizing underestimates by ~20% because we are not accounting for IOPS tier. I will add IOPs-to-tier mapping table.'),
    (3,  'carol', 'Reproduced: the accepter VPC route table update is missing from our migration script. Adding the missing API call now. Fix will be in today\'s deploy.'),
    (3,  'alice', 'Fix deployed to staging. Testing with a /16 CIDR customer environment now. Will confirm before closing.'),
    (12, 'dave',  'PagerDuty escalation is now live. Tested with a synthetic P1 alert — escalated correctly at 4h mark. Slack message and call triggered.'),
    (10, 'eva',   'Customer health score formula agreed with CSM team: uptime 40%, ticket volume 30%, resource util 20%, NPS 10%. Dashboard build starting.'),
    # TIR issues
    (18, 'alice', 'Found the root cause: PodDisruptionBudget on the logging DaemonSet is set to maxUnavailable=0. Cluster autoscaler cannot drain the node. Fixing.'),
    (18, 'bob',   'PDB updated to maxUnavailable=1. Cluster autoscaler drained 12 idle nodes within 10 min. Saving ~₹40k/month in idle compute.'),
    (21, 'carol', 'Ceph network traces show the 10GbE backbone between racks is saturated during backup jobs. Separating backup traffic to dedicated VLAN.'),
    (30, 'dave',  'SOC 2 evidence collection at 72%. Gap report: vendor risk assessments for 8 vendors still pending. Need sign-off from legal on template.'),
    (34, 'eva',   'VAPT finding 1 (SSRF): webhook URL is validated against allowlist now. Finding 2 (IDOR): added object-level permission check. Finding 3: OTP rate limit added.'),
    (34, 'alice', 'All 3 critical findings patched and retested with pen test firm. Awaiting their sign-off for closure. Expected by Friday.'),
    # MAC issues
    (36, 'alice', 'WeasyPrint issue: Indian number format uses comma after 2 digits (10,00,000) but the library expects 3-digit grouping. Switching to custom formatter.'),
    (38, 'bob',   'GST HSN code requirement confirmed with CA. For cloud compute services: HSN 998315. For managed DB: 998313. Adding to invoice line items.'),
    (38, 'carol', 'Invoice template updated. Tested with 50 sample invoices — all generating correctly with HSN codes. Ready for review.'),
    (41, 'dave',  'Quota increase self-serve is live in staging. Auto-approve up to 2× is working. Edge case: customers at 0 usage get flagged for manual review — fixing.'),
    (50, 'eva',   'GPU usage "initialising" state is deployed. New VMs now show spinner with tooltip "Monitoring agent starting up — data available in ~15 min." Looks clean.'),
    (50, 'alice', 'Tested on 3 new VMs — all showing initialising state correctly. After 12-14 min, data appeared. Closing once we confirm on production.'),
]

SAVED_VIEWS = [
    ('Urgent issues',       {'priority': ['urgent']},                             True,  'anchor',   'All urgent issues across teams'),
    ('My sprint tasks',     {'has_cycle': True},                                  False, 'rocket',   'Tasks in the active sprint'),
    ('Unassigned work',     {'assignee': []},                                     True,  'users',    'Issues not yet assigned to anyone'),
    ('In progress — all',   {'status': ['in_progress']},                         True,  'clock',    'Everything currently being worked on'),
    ('Open bugs',           {'status': ['backlog','todo','in_progress'], 'label': ['Bug']}, True, 'bookmark', 'All open bugs across teams'),
]


class Command(BaseCommand):
    help = 'Seed E2E Networks demo data (--fresh to wipe and recreate)'

    def add_arguments(self, parser):
        parser.add_argument('--fresh', action='store_true', help='Wipe existing demo data first')
        parser.add_argument('--domain', type=str, default='e2enetworks.com', help='Email domain for seeded users')

    def handle(self, *args, **options):
        domain = options['domain']
        with transaction.atomic():
            if options['fresh']:
                self._wipe(domain)
            self._seed(domain)
        self.stdout.write(self.style.SUCCESS('\n✓ Demo data ready.'))
        self.stdout.write(f'  naman@{domain}   / password  (Owner)')
        self.stdout.write(f'  alice@{domain}   / password  (Admin)')
        self.stdout.write(f'  bob@{domain}     / password  (Admin)')
        self.stdout.write(f'  carol@{domain}   / password  (Member)')
        self.stdout.write(f'  dave@{domain}    / password  (Member)')
        self.stdout.write(f'  eva@{domain}     / password  (Member)')
        self.stdout.write('  Projects: TAS · TIR · MAC')

    def _wipe(self, domain):
        org = Organization.objects.filter(slug='e2e-networks').first()
        if org:
            Issue.objects.filter(project__organization=org).delete()
            Epic.objects.filter(project__organization=org).delete()
            WorkflowState.objects.filter(project__organization=org).delete()
            Label.objects.filter(organization=org).delete()
            SavedView.objects.filter(organization=org).delete()
            Project.objects.filter(organization=org).delete()
            Membership.objects.filter(organization=org).delete()
            org.delete()
        for prefix in ('naman', 'alice', 'bob', 'carol', 'dave', 'eva'):
            User.objects.filter(email=f'{prefix}@{domain}').delete()
        self.stdout.write('  Wiped existing demo data.')

    def _seed(self, domain):
        today = date.today()

        # ── Users ─────────────────────────────────────────────────────────────
        naman = self._upsert_user(f'naman@{domain}',  'Naman Moudgill')
        alice = self._upsert_user(f'alice@{domain}',  'Alice Chen')
        bob   = self._upsert_user(f'bob@{domain}',    'Bob Kim')
        carol = self._upsert_user(f'carol@{domain}',  'Carol Davis')
        dave  = self._upsert_user(f'dave@{domain}',   'Dave Park')
        eva   = self._upsert_user(f'eva@{domain}',    'Eva Sharma')
        users = [naman, alice, bob, carol, dave, eva]

        # ── Workspace ─────────────────────────────────────────────────────────
        org, created = Organization.objects.get_or_create(
            slug='e2e-networks',
            defaults={'name': 'E2E Networks'},
        )
        self.stdout.write(f'  {"Created" if created else "Using"} workspace: {org.name}')

        role_map = {
            naman: Membership.OWNER,
            alice: Membership.ADMIN,
            bob:   Membership.ADMIN,
            carol: Membership.MEMBER,
            dave:  Membership.MEMBER,
            eva:   Membership.MEMBER,
        }
        for user, role in role_map.items():
            Membership.objects.get_or_create(organization=org, user=user, defaults={'role': role})

        # ── Labels ────────────────────────────────────────────────────────────
        label_defs = [
            ('Bug',         '#ef4444'),
            ('Feature',     '#6366f1'),
            ('Improvement', '#f59e0b'),
            ('Docs',        '#3b82f6'),
            ('Urgent',      '#dc2626'),
        ]
        labels = {}
        for name, color in label_defs:
            obj, _ = Label.objects.get_or_create(organization=org, name=name, defaults={'color': color})
            labels[name] = obj

        # ── Projects ──────────────────────────────────────────────────────────
        tas, _ = Project.objects.get_or_create(organization=org, key='TAS', defaults={'name': 'Transformation and Solutions', 'icon': '🚀', 'color': '#6366f1'})
        tir, _ = Project.objects.get_or_create(organization=org, key='TIR', defaults={'name': 'TIR',                         'icon': '⚙️', 'color': '#f59e0b'})
        mac, _ = Project.objects.get_or_create(organization=org, key='MAC', defaults={'name': 'My Account',                  'icon': '👤', 'color': '#10b981'})
        project_map = {'TAS': tas, 'TIR': tir, 'MAC': mac}

        # ── Workflow states ────────────────────────────────────────────────────
        STATE_DEFS = [
            ('Backlog',     '#6b7280', 'backlog',   0),
            ('Todo',        '#3b82f6', 'unstarted', 1),
            ('In Progress', '#f59e0b', 'started',   2),
            ('In Review',   '#8b5cf6', 'started',   3),
            ('Done',        '#10b981', 'completed', 4),
            ('Cancelled',   '#ef4444', 'cancelled', 5),
        ]
        STATUS_TO_STATE = {
            'backlog': 'Backlog', 'todo': 'Todo', 'in_progress': 'In Progress',
            'done': 'Done', 'cancelled': 'Cancelled',
        }
        project_states = {}
        for project in [tas, tir, mac]:
            states = {}
            for name, color, stype, pos in STATE_DEFS:
                state, _ = WorkflowState.objects.get_or_create(
                    project=project, name=name,
                    defaults={'color': color, 'type': stype, 'position': pos},
                )
                states[name] = state
            project_states[project.id] = states

        # ── Epics ─────────────────────────────────────────────────────────────
        EPIC_DEFS = {
            'TAS': [
                ('Customer Migration',      'Automated migration tooling and assessment.',          '#6366f1', 'in_progress', today + timedelta(days=30)),
                ('Solution Architecture',   'Reference architectures, PoCs, and playbooks.',        '#f59e0b', 'in_progress', today + timedelta(days=60)),
                ('Delivery & Operations',   'SLA tracking, knowledge base, and partner portal.',    '#10b981', 'in_progress', today + timedelta(days=45)),
            ],
            'TIR': [
                ('Infrastructure Reliability', 'K8s, failover, storage, chaos engineering.',        '#ef4444', 'in_progress', today + timedelta(days=21)),
                ('Observability',              'Logging, metrics, tracing, alerting.',               '#8b5cf6', 'in_progress', today + timedelta(days=35)),
                ('Security & Compliance',      'SOC 2, zero-trust, pen test, VAPT remediation.',    '#f43f5e', 'in_progress', today + timedelta(days=50)),
            ],
            'MAC': [
                ('Billing & Invoicing',    'GST compliance, UPI, usage metering, credit notes.',    '#6366f1', 'in_progress', today + timedelta(days=14)),
                ('Account Management',     'Multi-user, API keys, quota, suspension workflow.',      '#0ea5e9', 'in_progress', today + timedelta(days=35)),
                ('Resource Management',    'Usage dashboard, snapshots, cost tags, feedback.',       '#10b981', 'backlog',     today + timedelta(days=60)),
            ],
        }
        project_epics = {}
        for proj_key, epic_list in EPIC_DEFS.items():
            project = project_map[proj_key]
            project_epics[proj_key] = []
            for name, desc, color, status, target_date in epic_list:
                epic, _ = Epic.objects.get_or_create(
                    project=project, name=name,
                    defaults={'description': desc, 'color': color, 'status': status,
                              'owner': naman, 'target_date': target_date},
                )
                project_epics[proj_key].append(epic)

        # ── Issues helper ─────────────────────────────────────────────────────
        def make_issues(issue_list, proj_key, epic_idx_map):
            project = project_map[proj_key]
            states  = project_states[project.id]
            epics   = project_epics[proj_key]
            existing = set(Issue.objects.filter(project__organization=org).values_list('title', flat=True))
            results = []
            for idx, (title, status, priority, assignee_idx, label_names, description) in enumerate(issue_list):
                if title in existing:
                    results.append(None)
                    continue
                state_name     = STATUS_TO_STATE.get(status, 'Backlog')
                workflow_state = states.get(state_name, states['Backlog'])
                epic_i         = epic_idx_map.get(idx)
                epic           = epics[epic_i] if epic_i is not None and epic_i < len(epics) else None
                issue = IssueService.create_issue(
                    project=project, creator=naman,
                    title=title, status=status, priority=priority,
                    description=description,
                    workflow_state_id=workflow_state.id,
                    epic_id=epic.id if epic else None,
                    assignee_id=users[assignee_idx].id,
                )
                issue.labels.set([labels[n] for n in label_names if n in labels])
                results.append(issue)
            return results

        TAS_EPIC_MAP = {0:0,1:0,2:0,3:0,4:0,5:0, 6:1,7:1,8:1,9:1,10:1,11:1, 12:2,13:2,14:2,15:2,16:2,17:2}
        TIR_EPIC_MAP = {0:0,1:0,2:0,3:0,4:0,5:0, 6:1,7:1,8:1,9:1,10:1,11:1, 12:2,13:2,14:2,15:2,16:2,17:2}
        MAC_EPIC_MAP = {0:0,1:0,2:0,3:0,4:0,5:0, 6:1,7:1,8:1,9:1,10:1,11:1, 12:2,13:2,14:2,15:2,16:2,17:2}

        tas_issues = make_issues(ISSUES_TAS, 'TAS', TAS_EPIC_MAP)
        tir_issues = make_issues(ISSUES_TIR, 'TIR', TIR_EPIC_MAP)
        mac_issues = make_issues(ISSUES_MAC, 'MAC', MAC_EPIC_MAP)
        total_created = sum(1 for i in tas_issues + tir_issues + mac_issues if i)
        self.stdout.write(f'  Issues created: {total_created}')

        # ── Sub-issues ────────────────────────────────────────────────────────
        if tas_issues[0]:
            for title, status, priority, assignee_idx in [
                ('Scan on-prem firewall rules and open ports',       S.DONE,        P.HIGH,   1),
                ('Calculate TCO: on-prem vs E2E Cloud',              S.IN_PROGRESS, P.HIGH,   2),
                ('Generate network topology diagram from scan',      S.TODO,        P.MEDIUM, 3),
            ]:
                if not Issue.objects.filter(title=title, project__organization=org).exists():
                    IssueService.create_issue(
                        project=tas_issues[0].project, creator=naman,
                        title=title, status=status, priority=priority,
                        parent_id=tas_issues[0].id,
                        workflow_state_id=project_states[tas_issues[0].project_id][STATUS_TO_STATE[status]].id,
                        assignee_id=users[assignee_idx].id,
                    )

        if mac_issues[3]:
            for title, status, priority, assignee_idx in [
                ('GPU minute-level metering API',                    S.IN_PROGRESS, P.HIGH,   1),
                ('Real-time cost widget in portal header',           S.TODO,        P.MEDIUM, 2),
                ('Spend threshold alert email template',             S.TODO,        P.LOW,    3),
            ]:
                if not Issue.objects.filter(title=title, project__organization=org).exists():
                    IssueService.create_issue(
                        project=mac_issues[3].project, creator=naman,
                        title=title, status=status, priority=priority,
                        parent_id=mac_issues[3].id,
                        workflow_state_id=project_states[mac_issues[3].project_id][STATUS_TO_STATE[status]].id,
                        assignee_id=users[assignee_idx].id,
                    )

        self.stdout.write('  Sub-issues created.')

        # ── Triage issues ─────────────────────────────────────────────────────
        triage_defs = [
            ('Reported: migration tool crashes on Windows Server 2012 R2',    tas, 2, P.HIGH,   ['Bug']),
            ('Reported: customer VPC peering limit hit — need quota increase', tir, 0, P.MEDIUM, ['Bug']),
            ('Reported: invoice shows wrong GSTIN for Tamil Nadu customers',   mac, 1, P.URGENT, ['Bug']),
            ('Reported: 2FA bypass possible with expired TOTP token',          mac, 0, P.URGENT, ['Bug', 'Urgent']),
            ('Reported: GPU dashboard blank for A40 instances',                tir, 3, P.HIGH,   ['Bug']),
        ]
        triage_count = 0
        for title, project, assignee_idx, priority, label_names in triage_defs:
            if not Issue.objects.filter(title=title, project__organization=org).exists():
                issue = IssueService.create_issue(
                    project=project, creator=users[assignee_idx],
                    title=title, status=S.BACKLOG, priority=priority,
                    is_triage=True,
                    workflow_state_id=project_states[project.id]['Backlog'].id,
                )
                issue.labels.set([labels[n] for n in label_names if n in labels])
                triage_count += 1
        self.stdout.write(f'  Triage issues: {triage_count}')

        # ── Sprints ───────────────────────────────────────────────────────────
        sprint_count = 0
        for project, p_issues in [(tas, tas_issues), (tir, tir_issues), (mac, mac_issues)]:
            valid = [i for i in p_issues if i]

            if not Cycle.objects.filter(project=project, name='Sprint 1').exists():
                s1 = Cycle.objects.create(
                    project=project, name='Sprint 1',
                    description='Foundation sprint.',
                    start_date=today - timedelta(weeks=9),
                    end_date=today   - timedelta(weeks=7),
                )
                for issue in valid[12:16]:
                    issue.cycle = s1; issue.save(update_fields=['cycle', 'updated_at'])
                sprint_count += 1

            if not Cycle.objects.filter(project=project, name='Sprint 2').exists():
                s2 = Cycle.objects.create(
                    project=project, name='Sprint 2',
                    description='Core features sprint.',
                    start_date=today - timedelta(weeks=6),
                    end_date=today   - timedelta(weeks=4),
                )
                for issue in valid[8:12]:
                    issue.cycle = s2; issue.save(update_fields=['cycle', 'updated_at'])
                sprint_count += 1

            if not Cycle.objects.filter(project=project, name='Sprint 3 (Active)').exists():
                s3 = Cycle.objects.create(
                    project=project, name='Sprint 3 (Active)',
                    description='Current sprint.',
                    start_date=today - timedelta(days=6),
                    end_date=today   + timedelta(days=8),
                )
                for issue in valid[:8]:
                    issue.cycle = s3; issue.save(update_fields=['cycle', 'updated_at'])
                sprint_count += 1

            if not Cycle.objects.filter(project=project, name='Sprint 4 (Upcoming)').exists():
                Cycle.objects.create(
                    project=project, name='Sprint 4 (Upcoming)',
                    description='Next sprint — planning in progress.',
                    start_date=today + timedelta(days=9),
                    end_date=today   + timedelta(days=23),
                )
                sprint_count += 1

        self.stdout.write(f'  Sprints created: {sprint_count}')

        # ── Estimates ─────────────────────────────────────────────────────────
        for issues_list, estimates in [
            (tas_issues, [8, 5, 5, 3, 3, 5, 2, 8, 5, 2, 5, 8, 3, 1, 3, 2, 3, 5]),
            (tir_issues, [5, 8, 5, 3, 3, 5, 3, 5, 2, 5, 3, 3, 8, 8, 2, 3, 5, 5]),
            (mac_issues, [3, 5, 8, 8, 3, 2, 5, 3, 3, 5, 3, 3, 5, 5, 3, 1, 3, 2]),
        ]:
            for issue, est in zip(issues_list, estimates):
                if issue:
                    issue.estimate = est
                    issue.save(update_fields=['estimate', 'updated_at'])

        # ── Due dates ─────────────────────────────────────────────────────────
        due_date_offsets = [
            (tas_issues, [(0, -1), (3, 0), (12, 2)]),
            (tir_issues, [(0, 1),  (3, -1), (12, 3), (16, 0)]),
            (mac_issues, [(0, 0),  (2, 1),  (3, 5)]),
        ]
        for issues_list, offsets in due_date_offsets:
            for idx, offset in offsets:
                if idx < len(issues_list) and issues_list[idx]:
                    issues_list[idx].due_date = today + timedelta(days=offset)
                    issues_list[idx].save(update_fields=['due_date', 'updated_at'])

        self.stdout.write('  Estimates + due dates applied.')

        # ── Comments ──────────────────────────────────────────────────────────
        all_issues = tas_issues + tir_issues + mac_issues
        user_by_name = {u.full_name.split()[0].lower(): u for u in users}
        comment_count = 0
        for issue_idx, author_name, body in COMMENTS:
            issue  = all_issues[issue_idx] if issue_idx < len(all_issues) else None
            author = user_by_name.get(author_name)
            if issue and author:
                Comment.objects.create(issue=issue, author=author, body=body)
                comment_count += 1
        self.stdout.write(f'  Comments created: {comment_count}')

        # ── Time logs ─────────────────────────────────────────────────────────
        tl_defs = [
            (tas_issues, 0,  naman, Decimal('4.0'), today - timedelta(days=2), 'Migration assessment tool — storage sizing fix'),
            (tas_issues, 3,  alice, Decimal('2.5'), today - timedelta(days=1), 'VPC peering route table debugging'),
            (tas_issues, 7,  bob,   Decimal('6.0'), today - timedelta(days=3), 'SAP HANA cluster setup and benchmarking'),
            (tir_issues, 0,  naman, Decimal('3.0'), today - timedelta(days=1), 'K8s PDB investigation and fix'),
            (tir_issues, 3,  alice, Decimal('4.0'), today - timedelta(days=4), 'Ceph network traffic analysis'),
            (tir_issues, 12, naman, Decimal('5.0'), today - timedelta(days=2), 'SOC 2 evidence collection'),
            (tir_issues, 16, bob,   Decimal('3.5'), today - timedelta(days=1), 'VAPT SSRF and IDOR fix + retest'),
            (mac_issues, 0,  carol, Decimal('2.0'), today - timedelta(days=3), 'WeasyPrint Indian number format fix'),
            (mac_issues, 2,  alice, Decimal('3.0'), today - timedelta(days=2), 'GST HSN code invoice template'),
        ]
        tl_count = 0
        for issues_list, idx, user, hours, log_date, note in tl_defs:
            issue = issues_list[idx] if idx < len(issues_list) else None
            if issue:
                TimeLog.objects.create(issue=issue, user=user, hours=hours, logged_date=log_date, note=note)
                tl_count += 1
        self.stdout.write(f'  Time logs created: {tl_count}')

        # ── Saved Views ───────────────────────────────────────────────────────
        view_count = 0
        for name, filters, is_shared, icon, description in SAVED_VIEWS:
            if not SavedView.objects.filter(organization=org, name=name).exists():
                SavedView.objects.create(
                    organization=org, name=name, filters=filters,
                    created_by=naman, is_shared=is_shared,
                    icon=icon, description=description,
                )
                view_count += 1
        self.stdout.write(f'  Saved views created: {view_count}')

    def _upsert_user(self, email, full_name):
        user, created = User.objects.get_or_create(
            email=email,
            defaults={'full_name': full_name, 'is_active': True},
        )
        if created:
            user.set_password('password')
            user.save(update_fields=['password'])
            self.stdout.write(f'  Created user: {email}')
        return user
