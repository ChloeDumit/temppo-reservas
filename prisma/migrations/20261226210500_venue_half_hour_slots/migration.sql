-- Clubs offer times every 30 minutes instead of every 15.
-- Until now a club had no screen to choose this, so 15 was the default and
-- not a decision. One that opens at a quarter past or a quarter to keeps 15,
-- or it would lose its first slot. Bookings already made are not touched.
UPDATE "Studio" s
SET "slotStepMinutes" = 30
WHERE s."vertical" = 'VENUES'
  AND s."slotStepMinutes" = 15
  AND NOT EXISTS (
    SELECT 1
    FROM "Space" sp
    JOIN "SpaceHours" h ON h."spaceId" = sp."id"
    WHERE sp."studioId" = s."id" AND h."startMin" % 30 <> 0
  );
