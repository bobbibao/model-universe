# pg_dump of the same version as the database, with age to encrypt and rclone to reach the bucket.
FROM pgvector/pgvector:pg18
RUN apt-get update \
  && apt-get install --yes --no-install-recommends age ca-certificates rclone \
  && rm -rf /var/lib/apt/lists/* \
  && install --directory --owner=postgres --mode=700 /work
COPY backup.sh restore.sh storage.sh count-rows.sql /opt/backup/
USER postgres
WORKDIR /work
ENTRYPOINT ["/opt/backup/backup.sh"]
