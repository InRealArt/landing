-- Traductions anglaises des onglets de /faq (à exécuter à la main, ou à saisir dans le back-office).
-- Au 23/12/2026 : ids 8 à 13 sans traduction, id 14 traduit « PageStore ».
-- La page se met à jour en 5 minutes au plus.
INSERT INTO landing."Translation" ("entityType", "entityId", "field", "value", "languageId")
SELECT 'DetailedFaqHeader', v.id, 'name', v.value, l.id
FROM (VALUES
    (8,  'Discover InRealArt'),
    (9,  'For artists'),
    (10, 'For collectors, businesses & art lovers'),
    (11, 'How it works & services'),
    (12, 'For institutions'),
    (13, 'For artists'' associations'),
    (14, 'Catalogue and artwork sheets')
) AS v(id, value)
CROSS JOIN landing."Language" l
WHERE l.code = 'en'
ON CONFLICT ("entityType", "entityId", "field", "languageId")
DO UPDATE SET "value" = EXCLUDED."value";
