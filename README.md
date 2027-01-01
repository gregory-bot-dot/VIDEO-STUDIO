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

## V2.4 — production hybride, voix et moteurs de secours

Dans l'étape IA, choisis une scène, puis **Créer IA** ou **Vidéos libres**. Pexels et Pixabay sont recherchés via le Worker AI Hub ; une clé gratuite de la banque est nécessaire. Le Worker réutilise la clé chiffrée enregistrée dans le catalogue du propriétaire si elle existe, ou la clé explicitement saisie dans Video Studio (mémoire de page uniquement). Aucune clé n'est incorporée au code. Recherche manuelle, 12 résultats maximum, cache de 24 h, quotas fournisseurs lorsqu'ils sont communiqués. Le filtre vertical est facultatif (Pixabay : filtre après réception). Le proxy n'accepte que les MP4 des CDN allowlistés, sans redirection, limités à 25 Mo ; les formats ou hôtes non compatibles sont écartés. Le clip choisi est copié en stockage local, associé à la scène après confirmation si remplacement, muet, avec crédit auteur/source conservé dans le projet et les sauvegardes. Export : liste des crédits à copier ; ils ne sont pas incrustés dans le fichier MP4. Respecter les licences [Pexels](https://www.pexels.com/license/) et [Pixabay](https://pixabay.com/service/license-summary/) ; les clips servent au montage, pas à une redistribution brute. Les API nécessitent un test réel avec les clés de l'utilisateur.

**Voix off française** : modèle Piper-Plus depuis le [Space CPU public](https://huggingface.co/spaces/ayousanz/piper-plus-demo), synthèse standard uniquement (aucun clonage), maximum 600 caractères par scène, aucun quota GPU. Un WAV réel a été obtenu sur la phrase de test neutre le 1er janvier 2027 ; la fidélité et la diction doivent être écoutées sur l'appareil. Le modèle public est expérimental et susceptible d'être indisponible. Le texte est transmis au Space, donc ne pas envoyer de texte confidentiel. Le fichier WAV est préécoutable, puis rattaché à la scène seulement après validation ; possibilité explicite d'allonger une scène si la voix dépasse sa durée. Les clips et voix précédents restent intacts en cas de refus. Le suivi vocal conserve l'identifiant localement ; la récupération ne déclenche aucun nouveau calcul. Aucun fichier distant ne reste garanti après expiration.

LTX 0.9.8 Distilled (texte→vidéo, 1–5 s, réservation annoncée 60 s) et Wan 2.1 Fast (photo→vidéo, 1–3 s, réservation annoncée 60–75 s, 4 étapes) sont des options bêta. Les deux Spaces sont publics ZeroGPU et leurs API ont été inspectées le 1er janvier 2027 : [LTX Distilled](https://huggingface.co/spaces/Lightricks/ltx-video-distilled) et [Wan Fast](https://huggingface.co/spaces/multimodalart/wan2-1-fast). Aucun premier clip GPU n'a été lancé pour ne pas dépenser le quota ; ils ne sont pas activés automatiquement ni comptabilisés comme quota indépendant. LTX 2.5, Wan 2.2 et Wan 2.2 Preview gardent leurs appels et limites. Pas de service payant ni de basculement automatique. 

## V2.5 — assistant de scène et sous-titres automatiques

Chaque scène reçoit un conseil local (garder un clip existant, rechercher des plans réels, créer un clip IA ou animer une illustration existante) sans lancer de calcul. Le bouton de conseil ouvre la source recommandée. La recherche assistée utilise au plus une demande texte au fournisseur Cloudflare gratuit déjà autorisé, sans basculement ; en cas d'échec, mots-clés locaux. Les deux banques sont interrogées via leurs clés existantes avec le cache de 24 h ; les résultats et erreurs restent distingués, un fournisseur en panne n'empêche pas l'autre de répondre. Les clips ne sont jamais importés sans sélection et confirmation de remplacement. Le contexte texte est envoyé à AI Hub et les mots-clés aux banques ; éviter les données confidentielles.

Après préécoute puis validation d'une voix générée, la durée de la scène est par défaut ajustée dans les deux sens à la durée WAV mesurée, avec environ 0,12 s de marge ; décocher pour conserver le montage prévu. Les sous-titres sont découpés depuis la narration ou le sous-titre manuel, répartis proportionnellement sur la durée de la scène, visibles dans le lecteur et le MP4, téléchargeables séparément au format SRT. Ce ne sont ni des transcriptions audio ni des horodatages exacts par mot. Le rendu peut choisir un zoom, un panoramique ou une caméra fixe selon les dimensions et indications de la scène ; les vrais clips ne sont pas modifiés. Le placement de l'aperçu est indicatif, les paramètres d'export prévalent. Aucun nouveau calcul distant pour motion et sous-titres.

LTX 0.9.8 Optimisé (bêta) utilise un Space public distinct [DeepRat/LTX-Video-ZeroGPU-Optimized](https://huggingface.co/spaces/DeepRat/LTX-Video-ZeroGPU-Optimized), texte→vidéo, mono-passe 384×672, 1–5 s demandées. Vérification du runtime ZeroGPU, API /text_to_video et source publique le 1er janvier 2027 ; aucun calcul GPU lancé. Réservation estimée 30–86 s selon la durée, même quota partagé, rejet préventif si quota confirmé insuffisant. Les moteurs existants et leurs requêtes ne sont pas changés. SVD standard et AnimateLCM-SVD non activés (base SVD et conditions d'usage commercial à clarifier) ; CogVideoX en pause, certains autres Spaces en erreur ou pages statiques sans service ; pas d'activation sur la seule foi d'un README.

Tests de logique : `node --test tests/*.test.cjs`. La compatibilité Safari, les clés Pexels/Pixabay et le nouveau premier clip restent à valider sur l'appareil.

## V2.6 — assistant de production guidée

Dans Storyboard, une scène réellement vierge et un sujet permettent de proposer un storyboard complet (15, 30, 60 ou 90 s, 3 à 12 scènes, une demande texte au fournisseur Cloudflare explicitement autorisé en gratuit). La proposition est provisoire : elle ne remplace jamais un projet contenant déjà un média, et doit être acceptée. Vérifier les affirmations factuelles avant utilisation. Les projets existants peuvent préparer toutes les scènes localement, ou affiner leurs mots-clés et recommandations par une seule demande IA (12 scènes maximum). En cas d'échec IA, les plans locaux restent disponibles. Aucun clip, audio ou recherche de banque n'est lancé en masse : chaque média est sélectionné et validé par l'utilisateur dans l'onglet IA.

Chaque scène comporte un état de plan proposé, de plan validé, puis de rendu vérifié (Montage). Les validations sont enregistrées localement dans le projet ; les modifications de contenu invalident le plan, et les changements de durée, de média ou de style de sous-titres invalident la validation finale. Un export non validé du parcours guidé exige une confirmation de brouillon. Les projets manuels ne sont pas bloqués. Les sauvegardes transportent les styles et médias ; les validations sont à refaire après restauration (les clés médias changent).

Les sous-titres disposent de trois styles, trois tailles, deux couleurs et deux positions. Réglages par projet dans Montage, appliqués à l'aperçu et au MP4 ; le SRT reste du texte avec des temps estimés. L'aperçu est indicatif, l'export applique son cadrage et sa résolution. Les clips plus courts que la scène sont prolongés par son illustration disponible, sinon par la dernière image du clip avec un léger mouvement local (ou image fixe si le mouvement fixe est sélectionné). Le clip initial et sa piste restent inchangés. Aucun coût GPU ou service supplémentaire.

Voix française Piper-Plus : même voix standard, débit proposé automatiquement par analyse locale du sujet et de la scène, profil posé (length_scale 1,12), équilibré (1), dynamique (0,92), modifiables avant synthèse. Le Worker n'accepte que ces profils et conserve le chemin de génération/récupération existant. Ce ne sont pas des voix ni émotions différentes. Le réglage posé a renvoyé un WAV francophone valide lors d'un test réel du Space CPU ; écoute et qualité sur Safari à confirmer. Les six moteurs vidéo existants sont inchangés. Les tests de logique/DOM simulé ne prouvent pas la compatibilité Safari ou l'encodage MP4 réel.

## V2.7 — formats, transitions, contrôle qualité et illustrations Storylab

- Format par projet dans Export : 9:16 (720 × 1280), 16:9 (1280 × 720), 1:1 (720 × 720). Le canvas MP4 utilise réellement ces dimensions ; le placement conserve l’image entière ou la recadre selon le choix. L’aperçu adapte son cadre. Les générateurs de clips externes conservent leurs formats habituels. Les sauvegardes transportent le format, et les anciens projets restent verticaux par défaut.
- Transitions visuelles locales : coupe franche pour les scènes rapides/dynamiques, sinon court fondu au noir puis retour à l’image (maximum 320 ms de chaque côté, réduit pour les scènes courtes). Pas de chevauchement ni de modification des durées ou des pistes audio. Les anciennes validations du rendu doivent être refaites, car le rendu et son empreinte ont changé.
- Contrôle qualité dans Export : vérifie les fichiers locaux scène par scène (chargement d’image ou des métadonnées audio/vidéo, sans requête réseau), propose des corrections de durée, de média et de narration. Les liens distants sont signalés mais pas téléchargés. Une analyse facultative du texte du storyboard (12 scènes maximum) utilise le fournisseur texte gratuit déjà configuré ; elle ne visionne ni n’écoute les médias et ne vérifie pas les faits. Chaque correction est proposée, jamais appliquée automatiquement. L’analyse peut être limitée par le quota gratuit ; le contrôle local reste utilisable.
- Illustration via Storylab dans Génération IA : copie de la description et ouverture de Storylab sur la même origine GitHub Pages. L’utilisateur crée l’image dans Storylab avec son moteur gratuit existant, utilise « Envoyer vers Video Studio », sélectionne une image locale de ce dossier et l’associe explicitement à la scène de destination. L’image est matérialisée et décodée avant écriture ; en cas d’échec, l’ancien projet et le transfert restent intacts. Le dossier complet reste disponible pour un import séparé, sans être consommé par l’import individuel. Les médias distants non récupérés et les fichiers SVG ne sont pas importés individuellement. Aucun changement de Storylab, AI Hub, fournisseur vidéo, compte ou abonnement.
- L’export MP4 dépend toujours du navigateur, nécessite l’application visible (maximum 180 s) et n’est pas garanti sur chaque appareil/codec. Les tests simulent la lecture et l’encodage pour vérifier le contrôle des dimensions et les transactions ; tester les trois formats et un retour Storylab réel sur Safari.


## V2.8 — première étape Studio créatif

Le projet Video Studio reste sur la même URL et conserve son catalogue local. Atelier d’idées intégré : trois idées locales par univers ou une demande texte explicite à AI Hub (route gratuite existante, aucun fallback payant). Une idée validée crée un nouveau projet et préserve le brouillon précédent. Accès à Storylab, What If Lab et Avatar Live : les anciens espaces restent indépendants et aucun transfert de données supplémentaire n’est automatique.

Module Google Flow assisté dans l’onglet IA : prompt texte ou image de référence, format du projet, durée 4/6/8 s, copie et ouverture du site. Import MP4 local (25 Mio maximum) lié à la scène préparée, confirmation avant remplacement, aucun appel à Flow, aucun identifiant Google, aucune lecture de quota. L’import conserve le storyboard, la narration et la durée de la scène, et coupe le son du clip comme pour les autres clips IA. Le compteur quotidien réel est à consulter dans Flow. Les prompts, recherches et générations valides ne garantissent pas la précision documentaire : vérifier les sources. La fusion des moteurs d’images, des dossiers de recherche et de la bibliothèque multi-appareils n’est pas encore réalisée. Test Safari sur appareil nécessaire.


## V2.9 — images directement dans Studio créatif

Le module Images de l’onglet IA permet de préparer une description de scène ou une image indépendante, sélectionner un style et un format, puis générer avec la connexion Google Storylab et sa route Agnes existante. Les clés serveur chiffrées ne sont jamais lues ni copiées dans Video Studio. Le module exige une confirmation explicite que toutes les clés enregistrées ne peuvent pas engendrer de coût : le serveur existant ne fournit aucune preuve automatique du forfait. Aucun paiement, ajout de clé, changement de fournisseur, relance client ou génération automatique. En cas de quota, le délai de reprise est partagé avec Storylab sur la même origine. Le serveur historique peut encore essayer une autre de ses clés sur erreur 5xx.

L’image est prévisualisée, téléchargeable ou associée explicitement à la scène d’origine avec les écritures média locales existantes. Une image indépendante n’écrase aucune scène. Les fichiers PNG/JPEG/WebP sont validés par signature et limités à 8 Mio. Si Agnes retourne un lien, la récupération directe sans nouvelle génération est proposée ; en cas de CORS, téléchargement manuel puis import. Un résultat non téléchargé/non associé n’est pas persistant au rechargement. Aucune photo personnelle n’est envoyée : génération textuelle uniquement. Import de photos locales possible sans connexion. Le serveur, les anciens espaces Storylab, What If Lab, AI Hub et ANGUS ne sont pas modifiés. Essai réel de connexion et génération sur l’appareil nécessaire.


## V2.9.1 — Agnes en direct (par défaut)

Le module Images utilise par défaut `https://apihub.agnes-ai.com/v1/images/generations` sans passer par le serveur Storylab. La première clé Agnes existante est récupérée depuis le stockage local partagé de Storylab sur la même origine, sans l'afficher ; à défaut, une clé peut être saisie dans le champ masqué et n'est pas enregistrée par Studio créatif. Le mode direct ne nécessite pas de connexion Google Storylab. La clé part uniquement vers Agnes, via HTTPS et sans redirection ; aucun basculement automatique, aucune rotation de clés ni relance client. Le serveur historique reste une option manuelle, avec sa propre authentification. La confirmation d'absence de facturation et le délai de reprise partagé sont conservés (15 minutes par défaut en direct si aucune indication n'est donnée). Le fonctionnement réel reste soumis aux quotas et à la politique CORS d'Agnes.


## V2.10 — référence Flow et clé locale persistante

En mode direct, le bouton Enregistrer la clé conserve volontairement la clé Agnes dans le stockage local du navigateur (non chiffré), sans l’envoyer au serveur Storylab. Oublier la clé Studio ne supprime pas les clés Storylab existantes. La confirmation d’usage exclusivement gratuit reste requise.

Flow : la référence peut venir de l’illustration locale d’une scène, du dernier aperçu image ou d’un fichier PNG/JPEG/WebP. L’image sélectionnée est prévisualisée, téléchargeable, liée à une scène et conservée dans un emplacement local de référence ; une nouvelle sélection remplace l’ancienne, sans modifier l’illustration de la scène. Si la sauvegarde locale échoue, elle reste disponible dans la page. Pour le compte Flow gratuit, le téléchargement, l’ajout de l’image, la génération et la récupération du MP4 sont manuels ; aucune API Flow n’est appelée. La référence peut aussi être préparée dans Wan, sans lancer automatiquement de GPU ; ce moteur utilise le quota Hugging Face et nécessite confirmation. Les tests simulent les interfaces et ne consomment pas de crédits réels.
