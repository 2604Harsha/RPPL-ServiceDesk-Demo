from sqlalchemy import inspect, text

from database import engine


# ==========================================
# DATABASE RESET
# ==========================================

def reset_database():

    print("=" * 60)
    print("RPPL SERVICE DESK - DATABASE RESET")
    print("=" * 60)

    database_name = engine.url.database
    database_host = engine.url.host

    print(f"Database Name : {database_name}")
    print(f"Database Host : {database_host}")

    # ==========================================
    # DATABASE SAFETY CHECK
    # ==========================================

    if engine.dialect.name != "postgresql":
        print("ERROR: PostgreSQL database required.")
        return

    if database_host not in (
        "localhost",
        "127.0.0.1",
        "::1",
    ):
        print("ERROR: Remote database reset is blocked.")
        return

    try:

        inspector = inspect(engine)

        tables = inspector.get_table_names(
            schema="public"
        )

        # Preserve migration history
        tables = [
            table for table in tables
            if table != "alembic_version"
        ]

        if not tables:
            print("No tables found.")
            return

        print("\nTables to be cleared:\n")

        for index, table in enumerate(tables, 1):
            print(f"{index}. {table}")

        print("\nWARNING: All listed table data will be deleted.")
        print("This operation cannot be undone.")

        confirmation = input(
            "\nType RESET to continue: "
        ).strip()

        if confirmation != "RESET":
            print("\nDatabase reset cancelled.")
            return

        # ==========================================
        # CLEAR ALL TABLE DATA
        # ==========================================

        preparer = engine.dialect.identifier_preparer

        table_names = ", ".join(
            f'{preparer.quote_schema("public")}.'
            f'{preparer.quote_identifier(table)}'
            for table in tables
        )

        with engine.begin() as connection:

            connection.execute(
                text(
                    f"TRUNCATE TABLE {table_names} "
                    "RESTART IDENTITY RESTRICT"
                )
            )

        print("\n" + "=" * 60)
        print("DATABASE RESET SUCCESSFUL")
        print("=" * 60)

        print(f"Total tables cleared: {len(tables)}")
        print("All records deleted.")
        print("Auto-increment IDs reset.")
        print("Table structures preserved.")

    except Exception as error:

        print("\nDATABASE RESET FAILED")
        print(str(error))

    finally:

        engine.dispose()


# ==========================================
# RUN SCRIPT
# ==========================================

if __name__ == "__main__":
    reset_database()