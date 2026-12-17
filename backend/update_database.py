
from sqlalchemy import text
from database import engine


def update_database():

    print("=" * 60)
    print("RPPL SERVICE DESK - DATABASE MIGRATION")
    print("=" * 60)

    try:

        with engine.begin() as connection:

            database_name = connection.execute(
                text("SELECT current_database()")
            ).scalar()

            print(f"Database: {database_name}")

            # Update users table

            connection.execute(text("""
                ALTER TABLE users
                ADD COLUMN IF NOT EXISTS
                sub_department_id INTEGER
                REFERENCES sub_departments(id)
            """))

            print("[SUCCESS] Users table updated")

            # Update tickets table

            connection.execute(text("""
                ALTER TABLE tickets
                ADD COLUMN IF NOT EXISTS
                sub_department_id INTEGER
                REFERENCES sub_departments(id)
            """))

            print("[SUCCESS] Tickets table updated")

            # Create indexes

            connection.execute(text("""
                CREATE INDEX IF NOT EXISTS
                ix_users_sub_department_id
                ON users(sub_department_id)
            """))

            connection.execute(text("""
                CREATE INDEX IF NOT EXISTS
                ix_tickets_sub_department_id
                ON tickets(sub_department_id)
            """))

            print("[SUCCESS] Indexes created")

        print("=" * 60)
        print("DATABASE UPDATED SUCCESSFULLY")
        print("All existing data is preserved.")
        print("=" * 60)

    except Exception as error:

        print("DATABASE UPDATE FAILED")
        print(error)

        raise

    finally:

        engine.dispose()


if __name__ == "__main__":
    update_database()
