from database import SessionLocal

import models

from models import (
    TicketConfiguration,
    SLAPolicy,
    EscalationRule,
)


# ============================================================
# DEFAULT TICKET CONFIGURATIONS
# ============================================================

TICKET_CONFIGURATIONS = [

    {
        "config_key": "ticket_types",

        "config_name": "Ticket Types",

        "config_value": [
            "Incident",
            "Service Request",
        ],

        "description": (
            "Available ticket types."
        ),
    },

    {
        "config_key": "ticket_priorities",

        "config_name": "Ticket Priorities",

        "config_value": [
            "Critical",
            "High",
            "Medium",
            "Low",
        ],

        "description": (
            "Available ticket priority levels."
        ),
    },

    {
        "config_key": "ticket_statuses",

        "config_name": "Ticket Statuses",

        "config_value": [
            "New",
            "Assigned",
            "In Progress",
            "Pending User",
            "On Hold",
            "Resolved",
            "Closed",
            "Reopened",
            "Archived",
        ],

        "description": (
            "Ticket lifecycle statuses."
        ),
    },

    {
        "config_key": "ticket_impacts",

        "config_name": "Ticket Impact",

        "config_value": [
            "Low",
            "Medium",
            "High",
        ],

        "description": (
            "Available impact levels."
        ),
    },

    {
        "config_key": "ticket_urgencies",

        "config_name": "Ticket Urgency",

        "config_value": [
            "Low",
            "Medium",
            "High",
        ],

        "description": (
            "Available urgency levels."
        ),
    },

    {
        "config_key": "ticket_prefix",

        "config_name": "Ticket Number Prefix",

        "config_value": "RPPL",

        "description": (
            "Default ticket number prefix."
        ),
    },

    {
        "config_key": "auto_assignment",

        "config_name": "Auto Assignment",

        "config_value": {
            "enabled": False,
        },

        "description": (
            "Automatic ticket assignment settings."
        ),
    },

    {
        "config_key": "auto_closure",

        "config_name": "Auto Closure",

        "config_value": {
            "enabled": False,
            "days": 7,
        },

        "description": (
            "Close resolved tickets after a configured "
            "number of days."
        ),
    },

    {
        "config_key": "reopen_ticket",

        "config_name": "Reopen Ticket",

        "config_value": {
            "enabled": True,
            "days": 7,
        },

        "description": (
            "Ticket reopening settings."
        ),
    },

    {
        "config_key": "mandatory_fields",

        "config_name": "Mandatory Ticket Fields",

        "config_value": [
            "subject",
            "description",
            "department_id",
            "category",
        ],

        "description": (
            "Required fields during ticket creation."
        ),
    },
]


# ============================================================
# DEFAULT SLA POLICIES
# ALL TIME VALUES ARE IN MINUTES
# ============================================================

SLA_POLICIES = [

    {
        "policy_name": "Default Critical SLA",

        "priority": "Critical",

        "response_minutes": 30,

        "resolution_minutes": 240,
    },

    {
        "policy_name": "Default High SLA",

        "priority": "High",

        "response_minutes": 60,

        "resolution_minutes": 480,
    },

    {
        "policy_name": "Default Medium SLA",

        "priority": "Medium",

        "response_minutes": 240,

        "resolution_minutes": 2880,
    },

    {
        "policy_name": "Default Low SLA",

        "priority": "Low",

        "response_minutes": 480,

        "resolution_minutes": 7200,
    },
]


# ============================================================
# DEFAULT ESCALATION RULES
# ============================================================

ESCALATION_RULES = [

    {
        "rule_name": "Level 1 - Agent Reminder",

        "escalation_level": 1,

        "trigger_type": "SLA_PERCENTAGE",

        "trigger_percentage": 50,

        "escalate_to_role": "agent",

        "email_notification": True,

        "in_app_notification": True,
    },

    {
        "rule_name": "Level 2 - Manager Escalation",

        "escalation_level": 2,

        "trigger_type": "SLA_PERCENTAGE",

        "trigger_percentage": 80,

        "escalate_to_role": "manager",

        "email_notification": True,

        "in_app_notification": True,
    },

    {
        "rule_name": "Level 3 - Administrator Escalation",

        "escalation_level": 3,

        "trigger_type": "SLA_BREACH",

        "trigger_percentage": None,

        "escalate_to_role": "admin",

        "email_notification": True,

        "in_app_notification": True,
    },
]


# ============================================================
# SEED TICKET CONFIGURATION
# ============================================================

def seed_ticket_configurations(db):

    inserted = 0

    for item in TICKET_CONFIGURATIONS:

        existing = (
            db.query(TicketConfiguration)
            .filter_by(
                config_key=item["config_key"]
            )
            .first()
        )

        if existing:

            print(
                f"SKIPPED: {item['config_name']}"
            )

            continue

        configuration = TicketConfiguration(
            **item,
            is_active=True,
        )

        db.add(configuration)

        inserted += 1

        print(
            f"ADDED: {item['config_name']}"
        )

    return inserted


# ============================================================
# SEED GLOBAL SLA POLICIES
# ============================================================

def seed_sla_policies(db):

    inserted = 0

    for item in SLA_POLICIES:

        existing = (
            db.query(SLAPolicy)
            .filter_by(
                priority=item["priority"],

                department_id=None,

                sub_department_id=None,

                service_id=None,
            )
            .first()
        )

        if existing:

            print(
                f"SKIPPED: {item['policy_name']}"
            )

            continue

        policy = SLAPolicy(
            **item,

            department_id=None,

            sub_department_id=None,

            service_id=None,

            business_hours_only=False,

            pause_on_pending_user=True,

            pause_on_hold=False,

            breach_notification=True,

            is_active=True,
        )

        db.add(policy)

        inserted += 1

        print(
            f"ADDED: {item['policy_name']}"
        )

    return inserted


# ============================================================
# SEED ESCALATION RULES
# ============================================================

def seed_escalation_rules(db):

    inserted = 0

    for item in ESCALATION_RULES:

        existing = (
            db.query(EscalationRule)
            .filter_by(
                escalation_level=item["escalation_level"],

                department_id=None,

                sub_department_id=None,

                priority=None,
            )
            .first()
        )

        if existing:

            print(
                f"SKIPPED: {item['rule_name']}"
            )

            continue

        rule = EscalationRule(
            **item,

            department_id=None,

            sub_department_id=None,

            priority=None,

            is_active=True,
        )

        db.add(rule)

        inserted += 1

        print(
            f"ADDED: {item['rule_name']}"
        )

    return inserted


# ============================================================
# MAIN SEED FUNCTION
# ============================================================

def seed_data():

    db = SessionLocal()

    try:

        print("=" * 60)

        print("SEEDING SERVICE MANAGEMENT DEFAULTS")

        print("=" * 60)

        configuration_count = (
            seed_ticket_configurations(db)
        )

        sla_count = (
            seed_sla_policies(db)
        )

        escalation_count = (
            seed_escalation_rules(db)
        )

        db.commit()

        print("=" * 60)

        print(
            f"New Ticket Configurations: "
            f"{configuration_count}"
        )

        print(
            f"New SLA Policies: "
            f"{sla_count}"
        )

        print(
            f"New Escalation Rules: "
            f"{escalation_count}"
        )

        print("Service Management defaults are ready.")

        print("=" * 60)

    except Exception:

        db.rollback()

        raise

    finally:

        db.close()


if __name__ == "__main__":

    seed_data()