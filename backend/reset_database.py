
from sqlalchemy import inspect, text

from database import engine, Base

# Import all models to register table definitions
import models


# ============================================================
# RPPL SERVICE DESK - COMPLETE DATABASE RESET
# ============================================================

def reset_database():

    print("=" * 65)
    print("RPPL SERVICE DESK - COMPLETE DATABASE RESET")
    print("=" * 65)

    database_name = engine.url.database
    database_host = engine.url.host

    print(f"Database Name : {database_name}")
    print(f"Database Host : {database_host}")

    # ========================================================
    # DATABASE SAFETY CHECK
    # ========================================================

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

        existing_tables = inspector.get_table_names(
            schema="public"
        )

        model_tables = list(Base.metadata.tables.keys())

        if not model_tables:

            print("ERROR: No SQLAlchemy models registered.")
            print("Check models.py and Base imports.")
            return

        # ====================================================
        # DISPLAY EXISTING TABLES
        # ====================================================

        print("\nEXISTING DATABASE TABLES")
        print("-" * 65)

        if existing_tables:

            for index, table in enumerate(existing_tables, 1):

                print(f"{index}. {table}")

        else:

            print("No existing tables found.")

        # ====================================================
        # DISPLAY LATEST MODEL TABLES
        # ====================================================

        print("\nLATEST MODEL TABLES")
        print("-" * 65)

        for index, table in enumerate(model_tables, 1):

            print(f"{index}. {table}")

        # ====================================================
        # CONFIRMATION
        # ====================================================

        print("\n" + "=" * 65)
        print("WARNING: COMPLETE DATABASE RESET")
        print("=" * 65)

        print("All existing records will be permanently deleted.")
        print("All existing public tables will be dropped.")
        print("Tables will be recreated from the latest models.py.")
        print("New columns will be automatically created.")
        print("Old columns and obsolete tables will be removed.")
        print("Alembic migration history will also be removed.")
        print("This operation cannot be undone.")

        confirmation = input(
            "\nType RESET to continue: "
        ).strip()

        if confirmation != "RESET":

            print("\nDatabase reset cancelled.")
            return

        # ====================================================
        # DROP AND RECREATE DATABASE TABLES
        # ====================================================

        preparer = engine.dialect.identifier_preparer

        with engine.begin() as connection:

            print("\n[1/3] Dropping existing tables...")

            if existing_tables:

                table_names = ", ".join(
                    f'{preparer.quote_schema("public")}.'
                    f'{preparer.quote_identifier(table)}'
                    for table in existing_tables
                )

                connection.execute(
                    text(
                        f"DROP TABLE IF EXISTS "
                        f"{table_names} RESTRICT"
                    )
                )

                for table in existing_tables:

                    print(f"  Dropped: {table}")

            else:

                print("  No tables to drop.")

            # ================================================
            # CREATE LATEST DATABASE STRUCTURE
            # ================================================

            print("\n[2/3] Creating latest database tables...")

            Base.metadata.create_all(
                bind=connection,
                checkfirst=True,
            )

            # ================================================
            # VERIFY DATABASE STRUCTURE
            # ================================================

            print("\n[3/3] Verifying database structure...")

            new_inspector = inspect(connection)

            new_tables = new_inspector.get_table_names(
                schema="public"
            )

            for table in Base.metadata.sorted_tables:

                columns = new_inspector.get_columns(
                    table.name,
                    schema=table.schema or "public",
                )

                actual_columns = {
                    column["name"]
                    for column in columns
                }

                expected_columns = {
                    column.name
                    for column in table.columns
                }

                missing_columns = (
                    expected_columns - actual_columns
                )

                if missing_columns:

                    raise RuntimeError(
                        f"Missing columns in {table.name}: "
                        f"{missing_columns}"
                    )

                print(
                    f"  Verified: {table.name} "
                    f"({len(columns)} columns)"
                )

        # ====================================================
        # SUCCESS MESSAGE
        # ====================================================

        print("\n" + "=" * 65)
        print("DATABASE RESET SUCCESSFUL")
        print("=" * 65)

        print(f"Database Name        : {database_name}")
        print(f"Old Tables Removed   : {len(existing_tables)}")
        print(f"New Tables Created   : {len(new_tables)}")

        print("\nAll records deleted successfully.")
        print("Latest database structure created.")
        print("New model columns added successfully.")
        print("Auto-increment IDs reset.")
        print("Database structure verified.")

        print("\nDatabase is ready for initialization.")

    except Exception as error:

        print("\n" + "=" * 65)
        print("DATABASE RESET FAILED")
        print("=" * 65)

        print(f"Error: {error}")
        print("Database transaction rolled back.")

    finally:

        engine.dispose()


# ============================================================
# EXECUTE SCRIPT
# ============================================================

if __name__ == "__main__":

    reset_database()
