<?php
declare(strict_types=1);
define('RESOSOIN_DEMO_TEST',true);
require $argv[1]??dirname(__DIR__).'/web/resosoin.lepotager.org/demonstration.php';
function demo_check(bool $ok,string $label):void{if(!$ok)throw new RuntimeException($label);}
function demo_fails(callable $fn):bool{try{$fn();}catch(InvalidArgumentException $e){return true;}return false;}
$valid=['name'=>'Camille Exemple','email'=>'professionnel@example.org','organization'=>'Cabinet fictif','interest'=>'pilot','website'=>''];
demo_check(demo_validate($valid)['interest']==='pilot','Valid form');
demo_check(demo_fails(fn()=>demo_validate(array_replace($valid,['email'=>'invalid']))),'Reject invalid email');
demo_check(demo_fails(fn()=>demo_validate(array_replace($valid,['name'=>"Name\r\nBcc: spam@example.org"]))),'Reject header injection');
demo_check(demo_fails(fn()=>demo_validate(array_replace($valid,['organization'=>str_repeat('a',121)]))),'Reject oversize');
demo_check(demo_fails(fn()=>demo_validate(array_replace($valid,['interest'=>'medical']))),'Reject unknown intent');
demo_check(demo_fails(fn()=>demo_validate(array_replace($valid,['website'=>'spam']))),'Honeypot');
demo_check(demo_fails(fn()=>demo_validate(array_replace($valid,['name'=>['invalid']]))),'Reject array values');
demo_check(DEMO_RECIPIENT==='contact@lepotager.org','Fixed internal recipient');
$mail=demo_mail_content($valid,'test123');
demo_check(str_contains($mail['text'],"\r\nNom et prénom : Camille Exemple\r\nE-mail professionnel : professionnel@example.org\r\nCabinet ou structure : Cabinet fictif\r\n"),'Separate plain text lines');
demo_check(str_contains($mail['html'],'<strong>Nom et prénom</strong><br>Camille Exemple</p>'),'HTML name field');
demo_check(str_contains($mail['html'],'<strong>E-mail professionnel</strong><br>'),'HTML email line break');
demo_check(str_contains($mail['html'],'<strong>Cabinet ou structure</strong><br>Cabinet fictif</p>'),'HTML organization field');
demo_check(str_contains($mail['html'],'Échanger sur un futur pilote')&&str_contains($mail['text'],'Référence : test123'),'Interest and receipt preserved');
$unsafe=demo_mail_content(array_replace($valid,['name'=>'<img src=x onerror=alert(1)>','organization'=>'Cabinet & Associés']),'test123');
demo_check(!str_contains($unsafe['html'],'<img')&&str_contains($unsafe['html'],'&lt;img')&&str_contains($unsafe['html'],'Cabinet &amp; Associés'),'HTML escaping');
demo_check(str_contains(demo_mail_content(array_replace($valid,['organization'=>'']),'test123')['text'],'Non renseigné'),'Optional organization');

foreach(['collecte','relais'] as $intent){
    $contact=array_replace($valid,['interest'=>$intent,'email'=>'personne@example.org']);
    demo_check(demo_validate($contact)['interest']===$intent,'Valid public interest '.$intent);
    $notice=demo_mail_content($contact,'test123');
    $copy=demo_intent_copy($intent);
    demo_check($notice['subject']===$copy['subject']&&str_contains($notice['html'],$copy['heading']),'Specific subject and heading '.$intent);
    demo_check(str_contains($notice['html'],DEMO_INTERESTS[$intent])&&str_contains($notice['text'],$copy['next']),'Specific reason and follow-up '.$intent);
    demo_check(str_contains($notice['text'],'Adresse e-mail : personne@example.org')&&!str_contains($copy['success'],'démonstration'),'Public address and appropriate confirmation '.$intent);
}
demo_check(demo_interest(['collecte'])==='demo'&&demo_interest('medical')==='demo','Safe fallback intent');

$_SESSION=[];
$t=demo_token();
demo_check(strlen($t)===64&&demo_token()===$t,'Stable CSRF token');
$_SESSION['demo_token_at']=time()-DEMO_TOKEN_TTL-1;
demo_check(demo_token()!==$t,'Expired token renews');
$dir=sys_get_temp_dir().'/resosoin-rate-'.bin2hex(random_bytes(6));
mkdir($dir,0700);
try{
  $now=1796328000;
  for($i=0;$i<4;$i++)demo_check(demo_rate_take($dir,'192.0.2.1',$now+$i),'Allowed initial attempts');
  demo_check(!demo_rate_take($dir,'192.0.2.1',$now+5),'Per-IP limit');
  demo_check(demo_rate_take($dir,'192.0.2.2',$now+5),'Independent IP');
  demo_check(demo_rate_take($dir,'192.0.2.1',$now+1805),'Rate expires');
  demo_check(!str_contains(file_get_contents($dir.'/rate.json'),'192.0.2.'),'No raw IPs stored');
  demo_check((fileperms($dir.'/rate.json')&0077)===0,'Private counter');
  for($i=0;$i<25;$i++){
    $allowed=demo_rate_take($dir,'198.51.100.'.($i+1),$now+1810);
    if(!$allowed)break;
  }
  demo_check($i<25,'Global cap enforced');
}finally{
  foreach(glob($dir.'/*')?:[] as $p)unlink($p);
  rmdir($dir);
}
echo "RésoSoin demo : validation, destinataire fixe, jeton, compteur anti-abus OK (sans SMTP).\n";
