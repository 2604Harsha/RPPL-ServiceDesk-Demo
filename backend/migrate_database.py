from sqlalchemy import text

from database import engine


MIGRATIONS = {

    # Employee profile fields
    "users": {
        "mobile_number": "VARCHAR(30)",
        "project_name": "VARCHAR(150)",
        "site_location": "VARCHAR(150)",
        "reporting_manager": "VARCHAR(150)",
        "employment_type": "VARCHAR(50)",
    },

    # Ticket SLA fields
    "tickets": {
        "sla_started_at": "TIMESTAMP WITH TIME ZONE",
        "sla_deadline": "TIMESTAMP WITH TIME ZONE",
        "sla_clock_policy": "JSON",
        "sla_clock_elapsed_seconds": "DOUBLE PRECISION",
        "sla_clock_updated_at": "TIMESTAMP WITH TIME ZONE",
        "sla_clock_running": "BOOLEAN",
        "sla_first_response_at": "TIMESTAMP WITH TIME ZONE",
        "sla_response_elapsed_seconds": "DOUBLE PRECISION",
    },

    # Escalation configuration
    "escalation_rules": {
        "trigger_minutes": "INTEGER",
    },
}


def migrate_database():

    print("=" * 60)
    print("RPPL SERVICE DESK - DATABASE MIGRATION")
    print("=" * 60)

    print(f"Database host: {engine.url.host}")
    print(f"Database name: {engine.url.database}")

    if engine.dialect.name != "postgresql":

        raise RuntimeError(
            "PostgreSQL database required."
        )

    with engine.begin() as connection:

        for table_name, columns in MIGRATIONS.items():

            for column_name, column_type in columns.items():

                connection.execute(
                    text(
                        f'ALTER TABLE IF EXISTS public."{table_name}" '
                        f'ADD COLUMN IF NOT EXISTS '
                        f'"{column_name}" {column_type}'
                    )
                )

                print(
                    f"Checked: {table_name}.{column_name}"
                )

    print("=" * 60)
    print("Database migration completed successfully.")
    print("=" * 60)


if __name__ == "__main__":

    migrate_database()