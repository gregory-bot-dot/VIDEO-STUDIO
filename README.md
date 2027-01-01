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


## V1.5 — lecture et sauvegarde locale

- Le lecteur lit les clips et les voix transférés depuis Storylab, ainsi que les illustrations. La voix off remplace le son du clip si les deux existent. Les scènes s’enchaînent selon leur durée prévue ; Safari peut demander une nouvelle pression sur Lecture.
- Le bouton Modifier permet de choisir une image, une vidéo (y compris exportée d’Avatar Live) et une voix locale. Les nouvelles pièces jointes sont stockées sous de nouvelles clés pour ne pas modifier les médias d’un brouillon récupérable.
- Préparer la sauvegarde crée un fichier portable .vsproject (manifest JSON et octets médias, sans dépendance, sans clé ni serveur). Télécharger puis conserver dans Fichiers. Ouvrir une sauvegarde conserve le brouillon précédent et importe les fichiers sous de nouvelles clés. Les liens distants ne sont pas téléchargés automatiquement et peuvent expirer.
- Les schémas de transfert Storylab V1/V2 et les anciennes clés médias restent compatibles. L’export du film MP4 n’est pas encore activé. La compatibilité des codecs, lecture et téléchargement sur iPhone doit être validée sur l’appareil.

Tests de logique : `node --test tests/local-media.test.cjs`. IndexedDB et les éléments médias sont simulés dans ces tests ; ils ne prouvent pas la compatibilité Safari.

## V1.6 — génération de clips IA directement dans Video Studio

Chaque scène dispose d’un bouton **Générer IA**. LTX 2.5 produit une vidéo à partir d'une description ; Wan 2.2 anime l’illustration déjà présente ou une autre photo choisie dans Photos/Fichiers. Le calcul est distant via AI Hub et Hugging Face ZeroGPU. La connexion Firebase utilise le compte AI Hub ; le jeton HF personnel gratuit est facultatif et conservé en mémoire seulement. Le quota GPU est partagé par les deux moteurs, pas par vidéo. Aucun basculement payant ni relance automatique.
Le résultat MP4 est téléchargé depuis le Space et rattaché à la scène par une nouvelle clé locale, sans écraser ses anciennes données, ni changer sa durée ou sa narration. Le clip IA est lu sans son. Si le navigateur est interrompu, un suivi local permet de tenter de reprendre le résultat sans soumettre une seconde génération. Le résultat fournisseur peut expirer. Ne pas envoyer de photos personnelles ou confidentielles aux Spaces publics. La compatibilité de l’import et de la génération authentifiée reste à valider sur Safari iPhone.

## V2.0 — studio guidé

Interface claire en cinq étapes : Projet, Storyboard, Génération IA, Montage et Export. Le storyboard dispose de cartes visuelles ; la timeline permet de sélectionner et réordonner les scènes sans changer leurs médias. Les réglages de génération, le quota partagé et le suivi résident dans l’onglet IA. Les autres étapes restent accessibles durant une génération : le calcul distant déjà lancé n'est pas relancé lors d'une navigation interne. Une bannière indique l'activité ou un résultat à récupérer. La mise en veille, la fermeture de Safari ou la suspension de l'onglet peuvent interrompre le flux ; la récupération du même identifiant reste une tentative, pas une garantie d'exécution continue en arrière-plan.
Optimisations : seuls les médias de l'étape visible sont chargés, miniatures du storyboard lues à proximité de la zone visible (deux lectures en parallèle maximum), lecteur déchargé en quittant Montage, dernière étape sauvegardée. Le format de stockage et les sauvegardes des projets existants ne changent pas. L'export final MP4 n'est pas encore implémenté.

## V2.1 — Mes projets

Le catalogue local conserve le projet ouvert et les autres projets dans un seul enregistrement. L'ancien brouillon de secours est migré sans modifier ses médias. **Nouveau projet** ouvre un titre et un sujet vides ; une seule scène vierge est fournie. **Supprimer** demande une confirmation et retire uniquement le projet choisi ainsi que les clés médias qui ne sont référencées par aucun projet restant. Les sauvegardes téléchargées, Storylab et les autres appareils ne sont pas modifiés. Le changement de projet est bloqué pendant une génération en cours ou une écriture média ; les suivis IA interrompus restent associés à leur projet. Le stockage reste local, limité par le navigateur, et les anciens fichiers orphelins ne sont pas automatiquement purgés.

## V2.2 — bibliothèque, récupération et rendu local

Les projets sont triés par date de modification. Le titre d’un projet neuf est dérivé du sujet sans appel IA, sauf modification manuelle. Les miniatures utilisent une illustration locale ou distante lorsqu’elle est disponible. La corbeille conserve le projet et ses médias ; la restauration ouvre le projet ; seule une suppression définitive retire les clés non partagées. L’ancienne bibliothèque est compatible.

La récupération MP4 utilise la route authentifiée d’AI Hub avec le même jeton Hugging Face facultatif. Aucun second calcul n’est lancé. Un refus 403 de Gradio ou une expiration du fichier reste un blocage fournisseur : le suivi et les anciens clips sont conservés, mais aucune récupération ne peut être garantie. Les fichiers générés ne sont pas un stockage permanent.

Le premier export MP4 utilise exclusivement Canvas, Web Audio et MediaRecorder du navigateur : portrait 720 × 1280, scènes ordonnées, clips, images, voix importées, sous-titres facultatifs, cadrage ajusté ou recadré. Rendu en temps réel, au maximum 180 secondes, sans service cloud ni crédit IA. Le navigateur doit prendre en charge l’encodage MP4, la capture canvas et, pour les voix, Web Audio. Garde la page visible ; le rendu s’arrête si l’écran est verrouillé ou l’onglet masqué. Compatibilité Safari iOS et synchronisation audio/vidéo réelle à confirmer sur l’appareil cible. Les tests de logique simulent l’encodeur ; ils ne prouvent pas la compatibilité des codecs.

## V2.3 — descriptions et moteur de secours

La durée proposée est arrondie à celle de la scène, dans la limite de 1 à 5 s ; les scènes et les voix restent intactes. L'onglet IA permet de choisir le mouvement de caméra, ou de le laisser adapté à la scène. **Préparer la description avec l’IA** envoie uniquement un contexte texte borné à Cloudflare Workers AI, via AI Hub et son autorisation existante de forfait gratuit (sans fallback). La description française est proposée automatiquement sur cette action, puis modifiable ; la génération vidéo reste une action séparée. En cas d'échec, la description précédente reste disponible. Les 100 derniers brouillons sont conservés localement, par projet, scène et moteur ; la suppression définitive du projet retire ses brouillons.

LTX 2.5 et Wan 2.2 conservent leurs appels d'origine. Wan 2.2 Preview est une option bêta image-vers-vidéo, contrôlée par les capacités du Worker, utilisant le Space public [r3gm/wan2-2-fp8da-aoti-preview](https://huggingface.co/spaces/r3gm/wan2-2-fp8da-aoti-preview) (4 étapes, contrôles de sûreté activés). Son API publique et son runtime ZeroGPU ont été inspectés le 1er janvier 2027 ; un clip réel doit encore être validé. Même quota partagé, aucun abonnement ni basculement automatique. Les diagnostics vérifient seulement l'API, sans lancer de GPU ; ils ne garantissent pas la disponibilité du moteur, de la file ni du fichier. L'export peut animer légèrement les illustrations fixes (facultatif, sans IA et sans GPU distant).

Autres pistes contrôlées le 1er janvier 2027, non activées : LTX 2.3 Turbo et CogVideoX (Spaces en pause), Wan 2.1 (erreur runtime), Self-Forcing (flux TS, incompatible avec le contrat MP4 actuel), Kandinsky 6 (audio intégré), Wan 2.2 Remix SFW (licence des poids additionnels non établie), Wan 2.2 TI2V 5B (réservation GPU de 180 s). Les offres payantes, essais promotionnels et quotas contournés ne sont pas utilisés.
