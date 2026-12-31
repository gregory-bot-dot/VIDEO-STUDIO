# VIDEO-STUDIO

Studio mobile de création de mini-documentaires illustrés, pensé pour être piloté depuis un iPhone.

## V1 — prototype progressif

Cette première livraison fournit une interface web mobile, un projet pilote « L'histoire de l'électricité », un storyboard éditable scène par scène, l'import local d'illustrations, un aperçu vertical 9:16 avec animation légère et une sauvegarde locale.

## Lancer le prototype

Le projet est statique : ouvre `index.html` depuis un hébergement HTTPS (GitHub Pages, par exemple). Pour tester sur iPhone, utilise l'URL HTTPS du site.

## Limites connues

- Aucun export MP4 n'est encore activé.
- Aucune génération d'image, de voix ou de musique n'est appelée automatiquement.
- Les données sont stockées dans le navigateur de l'appareil : elles ne sont pas synchronisées entre appareils.
- Effacer les données du site peut supprimer les projets et illustrations enregistrés.
- La compatibilité et la stabilité doivent être testées sur le modèle d'iPhone cible.

## Principes

- Zéro abonnement et aucune API payante obligatoire.
- Priorité à Safari iOS et aux navigateurs mobiles.
- Dépendances open source avec licences vérifiées.
- ANGUS et AI Hub seront connectés ultérieurement, sans modifier leurs dépôts dans cette phase.

## Roadmap

1. Valider l'interface et le stockage local sur iPhone.
2. Tester les formats et codecs d'export MP4 sur iOS.
3. Ajouter le moteur de rendu et l'export.
4. Ajouter narration et sous-titres synchronisés.
5. Connecter Storylab, ANGUS et AI Hub après validation des contrats d'intégration.

## V1.1 — liaison avec Storylab

Depuis les plans de Storylab, **Envoyer vers Video Studio** prépare un dossier local (IndexedDB, même origine GitHub Pages). Dans Video Studio, **Importer le dossier** conserve l'ancien brouillon avant d'ouvrir le nouveau. Les plans, durées, narration, sous-titres, direction artistique et médias disponibles sont transférés sans appel IA, sans clé et sans serveur supplémentaire. Les clips et les voix enregistrées sont stockés pour la prochaine étape de montage ; seules les illustrations et les textes sont actuellement prévisualisés. Les images distantes peuvent expirer, et les plans dont les médias sont introuvables restent éditables. Les deux applications doivent être ouvertes dans le même navigateur et sur la même origine HTTPS.
