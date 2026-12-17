from sqlalchemy import inspect, text

from database import engine, Base
import models


def migrate_database():

    print("Starting database migration...")

    # Create missing tables
    Base.metadata.create_all(bind=engine)

    with engine.begin() as connection:

        inspector = inspect(connection)

        # ==========================================
        # USERS TABLE
        # ==========================================

        user_columns = {
            column["name"]
            for column in inspector.get_columns("users")
        }

        if "sub_department_id" not in user_columns:

            connection.execute(text("""
                ALTER TABLE users
                ADD COLUMN sub_department_id INTEGER
                REFERENCES sub_departments(id)
            """))

            print("Added users.sub_department_id")

        connection.execute(text("""
            CREATE INDEX IF NOT EXISTS
            ix_users_sub_department_id
            ON users (sub_department_id)
        """))

        # ==========================================
        # TICKETS TABLE
        # ==========================================

        ticket_columns = {
            column["name"]
            for column in inspector.get_columns("tickets")
        }

        if "sub_department_id" not in ticket_columns:

            connection.execute(text("""
                ALTER TABLE tickets
                ADD COLUMN sub_department_id INTEGER
                REFERENCES sub_departments(id)
            """))

            print("Added tickets.sub_department_id")

        connection.execute(text("""
            CREATE INDEX IF NOT EXISTS
            ix_tickets_sub_department_id
            ON tickets (sub_department_id)
        """))

    print("Database migration completed successfully.")


if __name__ == "__main__":
    migrate_database()