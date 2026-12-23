from database import Base, engine

import models

from service_management_models import (
    ServiceCatalog,
    TicketConfiguration,
    SLAPolicy,
    EscalationRule,
    KnowledgeArticle,
    Announcement,
)


def create_tables():

    tables = [
        ServiceCatalog.__table__,
        TicketConfiguration.__table__,
        SLAPolicy.__table__,
        EscalationRule.__table__,
        KnowledgeArticle.__table__,
        Announcement.__table__,
    ]

    print("=" * 60)

    print("CREATING SERVICE MANAGEMENT TABLES")

    print("=" * 60)

    with engine.begin() as connection:

        Base.metadata.create_all(
            bind=connection,
            tables=tables,
            checkfirst=True,
        )

        # Create new uniqueness indexes for existing tables
        # if they are not already present.

        required_indexes = {
            "uq_service_catalog_scope_name",
            "uq_active_sla_scope_priority",
        }

        for table in tables:

            for index in table.indexes:

                if index.name in required_indexes:

                    index.create(
                        bind=connection,
                        checkfirst=True,
                    )

    for table in tables:

        print(
            f"SUCCESS: {table.name}"
        )

    print("=" * 60)

    print("All Service Management tables are ready.")

    print("=" * 60)


if __name__ == "__main__":

    create_tables()