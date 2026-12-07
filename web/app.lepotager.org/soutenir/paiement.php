<?php
declare(strict_types=1);
// Ancien formulaire de contribution : aucun nouveau paiement intégré.
define('CONTRIBUTION_SESSION_NAME','verger_contribution');
define('CONTRIBUTION_SITE_ID','VergerNumerique');
define('CONTRIBUTION_SITE_HOST','app.lepotager.org');
define('CONTRIBUTION_RETURN_URL','https://app.lepotager.org/soutenir/retour.php');
require __DIR__.'/stancer-contribution.php';
contribution_start_session();
contribution_headers();
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405); header('Allow: POST'); exit('Méthode non autorisée.');
}
if (!contribution_same_origin()) { http_response_code(403); exit('Origine du formulaire invalide.'); }
session_write_close();
header('Location: /soutenir/', true, 303);
exit;
