<?php
declare(strict_types=1);

// Public RésoSoin contact form only. Never accept medical or patient data.
const DEMO_ORIGIN = 'https://resosoin.lepotager.org';
const DEMO_RECIPIENT = 'contact@lepotager.org';
const DEMO_TOKEN_TTL = 1800;
const DEMO_INTERESTS = ['demo'=>'Découvrir le prototype','pilot'=>'Échanger sur un futur pilote','collecte'=>'Être informé de la collecte','relais'=>'Relayer le projet'];

function demo_interest(mixed $value): string {
    return is_string($value)&&array_key_exists($value,DEMO_INTERESTS)?$value:'demo';
}
function demo_intent_copy(string $interest): array {
    return match(demo_interest($interest)){
        'collecte'=>['title'=>'Être informé de la collecte','intro'=>'Laissez vos coordonnées pour être informé du lancement de la campagne de financement participatif, sans paiement ni engagement.','subject'=>'RésoSoin — intérêt pour la collecte','heading'=>'Nouvelle demande d’information sur la collecte','next'=>'Informer cette personne du lancement de la campagne.','success'=>'Merci ! Votre demande a bien été transmise. Nous vous informerons par e-mail du lancement de la collecte.'],
        'relais'=>['title'=>'Relayer le projet','intro'=>'Laissez vos coordonnées pour recevoir les informations utiles pour relayer RésoSoin.','subject'=>'RésoSoin — proposition de relais','heading'=>'Nouvelle proposition de relais du projet','next'=>'Répondre avec les éléments utiles pour relayer le projet.','success'=>'Merci ! Votre proposition a bien été transmise. Nous vous recontacterons par e-mail avec les informations utiles.'],
        'pilot'=>['title'=>'Manifester mon intérêt pour un pilote','intro'=>'Indiquez vos coordonnées pour échanger sur un futur pilote, sans engagement ni donnée de santé.','subject'=>'RésoSoin — demande de démonstration','heading'=>'Nouvelle demande de démonstration','next'=>'Répondre à ce message pour convenir d’un échange.','success'=>'Merci ! Votre demande a bien été transmise. Nous vous recontacterons par e-mail au sujet du futur pilote.'],
        default=>['title'=>'Demander une démonstration','intro'=>'Découvrez le prototype lors d’un échange à distance, sans engagement et uniquement sur des données fictives.','subject'=>'RésoSoin — demande de démonstration','heading'=>'Nouvelle demande de démonstration','next'=>'Répondre à ce message pour convenir d’un échange.','success'=>'Merci ! Votre demande a bien été transmise. Nous vous recontacterons par e-mail pour convenir d’une démonstration.'],
    };
}

function demo_escape(string $value): string {
    return htmlspecialchars($value,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');
}
function demo_validate(array $input): array {
    $out=[];
    foreach(['name'=>100,'email'=>254,'organization'=>120,'interest'=>12,'website'=>150] as $key=>$max){
        $value=$input[$key]??'';
        if(!is_string($value)||!mb_check_encoding($value,'UTF-8')||mb_strlen($value,'UTF-8')>$max||preg_match('/[\x00-\x1f\x7f]/u',$value))
            throw new InvalidArgumentException('Vérifiez les champs du formulaire.');
        $out[$key]=trim($value);
    }
    if($out['website']!=='')throw new InvalidArgumentException('Vérifiez les champs du formulaire.');
    if($out['name']===''||!filter_var($out['email'],FILTER_VALIDATE_EMAIL)||!array_key_exists($out['interest'],DEMO_INTERESTS))
        throw new InvalidArgumentException('Renseignez votre nom, une adresse e-mail valide et votre souhait.');
    unset($out['website']);
    return $out;
}
function demo_private_dir(): string {
    // The hosting account has an existing private directory outside public_html.
    $parent=dirname(__DIR__,2).'/private';
    if(!is_dir($parent)||is_link($parent))throw new RuntimeException('Private directory unavailable');
    $dir=$parent.'/resosoin-demo';
    foreach([$dir,$dir.'/sessions'] as $path){
        if(!is_dir($path)&&!@mkdir($path,0700)&&!is_dir($path))throw new RuntimeException('Private directory unavailable');
        if(is_link($path)||!is_dir($path)||(fileperms($path)&0077)!==0)throw new RuntimeException('Unsafe private directory');
    }
    return $dir;
}
function demo_session(string $dir): void {
    if(session_status()===PHP_SESSION_ACTIVE)return;
    session_name('RESOSOIN_DEMO');
    ini_set('session.use_strict_mode','1');
    ini_set('session.use_only_cookies','1');
    ini_set('session.gc_maxlifetime',(string)DEMO_TOKEN_TTL);
    ini_set('session.gc_probability','1');
    ini_set('session.gc_divisor','100');
    session_save_path($dir.'/sessions');
    session_set_cookie_params(['lifetime'=>0,'path'=>'/demonstration.php','secure'=>true,'httponly'=>true,'samesite'=>'Strict']);
    if(!session_start())throw new RuntimeException('Session unavailable');
}
function demo_token(): string {
    $now=time();
    foreach(($_SESSION['demo_receipts']??[]) as $hash=>$receipt){
        if(!is_array($receipt)||($receipt['at']??0)<$now-DEMO_TOKEN_TTL)unset($_SESSION['demo_receipts'][$hash]);
    }
    if(!is_string($_SESSION['demo_token']??null)||($_SESSION['demo_token_at']??0)<$now-DEMO_TOKEN_TTL){
        $_SESSION['demo_token']=bin2hex(random_bytes(32));
        $_SESSION['demo_token_at']=$now;
    }
    return $_SESSION['demo_token'];
}
// Private, bounded abuse counter; raw IP addresses and form contents are never stored here.
function demo_rate_take(string $dir,string $ip,?int $now=null): bool {
    $now??=time();
    $lock=fopen($dir.'/rate.lock','c+b');
    if($lock===false)throw new RuntimeException('Rate limit unavailable');
    @chmod($dir.'/rate.lock',0600);
    $temp=null;
    try{
        if(!flock($lock,LOCK_EX))throw new RuntimeException('Rate limit unavailable');
        $file=$dir.'/rate.json';
        if(is_link($file))throw new RuntimeException('Unsafe rate file');
        $state=is_file($file)?json_decode((string)file_get_contents($file),true,512,JSON_THROW_ON_ERROR):['key'=>bin2hex(random_bytes(32)),'events'=>[]];
        if(!is_array($state)||!is_string($state['key']??null)||!preg_match('/^[a-f0-9]{64}$/D',$state['key'])||!is_array($state['events']??null))throw new RuntimeException('Invalid rate file');
        $fingerprint=hash_hmac('sha256',$ip,$state['key']);
        $events=[];$perIp=0;$hour=0;
        foreach($state['events'] as $event){
            if(!is_array($event)||!is_int($event['at']??null)||!is_string($event['id']??null))throw new RuntimeException('Invalid rate entry');
            if($event['at']<=$now-86400)continue;
            $events[]=$event;
            if($event['at']>$now-3600)$hour++;
            if($event['id']===$fingerprint&&$event['at']>$now-1800)$perIp++;
        }
        if($perIp>=4||$hour>=25||count($events)>=60)return false;
        $events[]=['id'=>$fingerprint,'at'=>$now];
        $data=json_encode(['key'=>$state['key'],'events'=>$events],JSON_THROW_ON_ERROR);
        $temp=tempnam($dir,'rate-');
        if($temp===false||!chmod($temp,0600)||file_put_contents($temp,$data)!==strlen($data)||!rename($temp,$file))throw new RuntimeException('Rate limit write failed');
        $temp=null;
        return true;
    }finally{
        if(is_string($temp)&&is_file($temp))@unlink($temp);
        flock($lock,LOCK_UN);fclose($lock);
    }
}
// Independent HTML and plain-text parts: mail clients must not collapse the field breaks.
function demo_mail_content(array $data,string $receipt): array {
    $organization=$data['organization']!==''?$data['organization']:'Non renseigné';
    $interest=DEMO_INTERESTS[$data['interest']];
    $copy=demo_intent_copy($data['interest']);
    $public=in_array($data['interest'],['collecte','relais'],true);
    $emailLabel=$public?'Adresse e-mail':'E-mail professionnel';
    $organizationLabel=$public?'Structure ou organisation':'Cabinet ou structure';
    $notice='Ne pas transmettre de données de santé.';
    $text=implode("\r\n",[
        'RÉSOSOIN — '.mb_strtoupper($copy['heading'],'UTF-8'),
        '',
        'DEMANDE',
        $interest,
        '',
        'COORDONNÉES',
        'Nom et prénom : '.$data['name'],
        $emailLabel.' : '.$data['email'],
        $organizationLabel.' : '.$organization,
        '',
        'SUITE À DONNER',
        $copy['next'],
        '',
        'Référence : '.$receipt,
        $notice,
    ]);
    $e=static fn(string $v):string=>demo_escape($v);
    $html='<!doctype html><html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'.$e($copy['subject']).'</title></head>'
        .'<body style="margin:0;padding:16px;background-color:#f0f7fc;color:#082c50;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;">'
        .'<div style="max-width:560px;margin:0 auto;background-color:#ffffff;border:1px solid #cbdde9;border-radius:12px;overflow:hidden;">'
        .'<div style="background-color:#073966;color:#ffffff;padding:20px 20px 16px;">'
        .'<p style="font-size:14px;letter-spacing:1px;margin:0 0 6px;font-weight:bold;">RÉSOSOIN</p>'
        .'<h1 style="font-size:23px;line-height:1.25;margin:0;color:#ffffff;">'.$e($copy['heading']).'</h1></div>'
        .'<div style="padding:20px;">'
        .'<h2 style="font-size:15px;margin:0 0 6px;color:#075e9b;">DEMANDE</h2>'
        .'<p style="font-size:17px;font-weight:bold;margin:0 0 22px;overflow-wrap:anywhere;">'.$e($interest).'</p>'
        .'<h2 style="font-size:15px;margin:0 0 10px;color:#075e9b;">COORDONNÉES</h2>'
        .'<p style="margin:0 0 12px;overflow-wrap:anywhere;"><strong>Nom et prénom</strong><br>'.$e($data['name']).'</p>'
        .'<p style="margin:0 0 12px;overflow-wrap:anywhere;"><strong>'.$e($emailLabel).'</strong><br><span style="word-break:break-word;">'.$e($data['email']).'</span></p>'
        .'<p style="margin:0 0 22px;overflow-wrap:anywhere;"><strong>'.$e($organizationLabel).'</strong><br>'.$e($organization).'</p>'
        .'<div style="padding:14px;background-color:#eaf7ff;border-left:4px solid #075e9b;border-radius:6px;color:#082c50;">'
        .'<p style="margin:0;"><strong>Suite à donner</strong><br>'.$e($copy['next']).'</p></div>'
        .'<p style="margin:20px 0 0;font-size:13px;color:#415b70;">Référence : '.$e($receipt).'</p>'
        .'<p style="margin:6px 0 0;font-size:13px;color:#415b70;">'.$e($notice).'</p>'
        .'</div></div></body></html>';
    return ['subject'=>$copy['subject'],'text'=>$text,'html'=>$html];
}
function demo_send(array $data,string $receipt): void {
    // Reuse the already configured Potager SMTP, without altering other forms.
    $bootstrap=dirname(__DIR__).'/lepotager.org/includes/mail-bootstrap.php';
    if(!is_file($bootstrap)||!is_readable($bootstrap))throw new RuntimeException('Contact mailer unavailable');
    require_once $bootstrap;
    $content=demo_mail_content($data,$receipt);
    $mailer=site_mailer();
    $mailer->addAddress(DEMO_RECIPIENT,'RésoSoin — Le Potager du Web');
    $mailer->addReplyTo($data['email'],$data['name']);
    $mailer->Subject=$content['subject'];
    $mailer->isHTML(true);
    $mailer->Body=$content['html'];
    $mailer->AltBody=$content['text'];
    if(!$mailer->send())throw new RuntimeException('Contact message not accepted');
}
function demo_form_page(array $result,int $status,array $values=[]): never {
    http_response_code($status);
    header('Content-Type: text/html; charset=UTF-8');
    $e=static fn(string $s):string=>demo_escape($s);
    $ok=!empty($result['receipt'])&&!empty($result['ok']);
    $message=(string)($result['message']??'');
    $token=(string)($result['token']??'');
    $interest=demo_interest($values['interest']??$result['interest']??$_GET['interest']??null);
    $copy=demo_intent_copy($interest);
    $back=in_array($interest,['collecte','relais'],true)?'/#soutenir':'/professionnels/';
    echo '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>'.$e($copy['title']).' — RésoSoin</title><link rel="icon" type="image/png" href="/assets/logo.png"><link rel="stylesheet" href="/assets/site.css?v=20261203-demo1"></head><body><main class="demo-page"><div class="demo-panel"><p class="eyebrow">RésoSoin · contact</p><h1>'.$e($copy['title']).'</h1><p>'.$e($copy['intro']).'</p>';
    if($message!=='')echo '<p class="demo-feedback" role="'.($ok?'status':'alert').'" data-state="'.($ok?'success':'error').'">'.$e($message).'</p>';
    if($ok){
        echo '<a class="btn" href="'.$e($back).'">Revenir à la présentation</a>';
    }elseif($token!==''){
        echo '<form method="post" action="/demonstration.php"><input type="hidden" name="token" value="'.$e($token).'">'
            .'<label class="demo-field">Nom et prénom *<input name="name" type="text" autocomplete="name" required maxlength="100" value="'.$e((string)($values['name']??'')).'"></label>'
            .'<label class="demo-field">Adresse e-mail *<input name="email" type="email" autocomplete="email" required maxlength="254" value="'.$e((string)($values['email']??'')).'"></label>'
            .'<label class="demo-field">Structure ou organisation <span class="demo-optional">(facultatif)</span><input name="organization" type="text" autocomplete="organization" maxlength="120" value="'.$e((string)($values['organization']??'')).'"></label>'
            .'<label class="demo-field">Votre souhait<select name="interest">';
        foreach(DEMO_INTERESTS as $key=>$label)echo '<option value="'.$e($key).'"'.($interest===$key?' selected':'').'>'.$e($label).'</option>';
        echo '</select></label><div hidden aria-hidden="true"><label>Ne pas remplir<input name="website" type="text" tabindex="-1" autocomplete="off"></label></div>'
            .'<p class="demo-privacy">Ces coordonnées servent uniquement à traiter votre demande, notamment vous informer du lancement de la collecte si vous le demandez. Aucune inscription à une newsletter générale. Ne renseignez aucune donnée de patient ni information médicale. Pour vos droits ou une demande de suppression : <a href="mailto:contact@lepotager.org">contact@lepotager.org</a>. <a href="https://app.lepotager.org/mentions-legales.html">Mentions légales</a>.</p><p class="demo-privacy">* Champs obligatoires.</p>'
            .'<div class="demo-actions"><button type="submit" class="btn">Envoyer ma demande</button><a class="btn secondary" href="'.$e($back).'">Annuler</a></div></form>';
    }else{
        echo '<div class="demo-actions"><a class="btn secondary" href="/demonstration.php?interest='.$e($interest).'">Ouvrir de nouveau le formulaire</a><a href="'.$e($back).'">Retour à la présentation</a></div>';
    }
    echo '</div></main></body></html>';
    exit;
}
function demo_respond(array $result,int $status=200,array $values=[]): never {
    $json=($_GET['format']??'')==='json';
    if(session_status()===PHP_SESSION_ACTIVE)session_write_close();
    if(!$json)demo_form_page($result,$status,$values);
    http_response_code($status);
    header('Content-Type: application/json; charset=UTF-8');
    echo json_encode($result,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
    exit;
}
function demo_error(string $message,int $status,bool $refresh=false,array $values=[]): never {
    $out=['ok'=>false,'message'=>$message,'refreshToken'=>$refresh];
    if(($_GET['format']??'')!=='json'&&session_status()===PHP_SESSION_ACTIVE)$out['token']=demo_token();
    demo_respond($out,$status,$values);
}

if(defined('RESOSOIN_DEMO_TEST')&&RESOSOIN_DEMO_TEST===true&&PHP_SAPI==='cli')return;
ini_set('display_errors','0');
header('Cache-Control: no-store, private, max-age=0');
header('X-Robots-Tag: noindex, nofollow');
header('Referrer-Policy: same-origin');
$method=$_SERVER['REQUEST_METHOD']??'GET';
if(!in_array($method,['GET','HEAD','POST'],true)){
    header('Allow: GET, HEAD, POST');
    demo_respond(['ok'=>false,'message'=>'Méthode non autorisée.'],405);
}
if($method==='HEAD'){http_response_code(200);exit;}
if($method==='POST'){
    if((int)($_SERVER['CONTENT_LENGTH']??0)>8192)demo_respond(['ok'=>false,'message'=>'Formulaire trop volumineux.'],413);
    if(isset($_SERVER['HTTP_ORIGIN'])&&$_SERVER['HTTP_ORIGIN']!==DEMO_ORIGIN)
        demo_respond(['ok'=>false,'message'=>'Origine de la demande non autorisée.'],403);
    if(($_SERVER['HTTP_SEC_FETCH_SITE']??'')==='cross-site')
        demo_respond(['ok'=>false,'message'=>'Origine de la demande non autorisée.'],403);
}
try{
    $dir=demo_private_dir();
    demo_session($dir);
    if($method==='GET')demo_respond(['ok'=>true,'token'=>demo_token()]);
    $token=$_POST['token']??null;
    if(!is_string($token)||!preg_match('/^[a-f0-9]{64}$/D',$token))demo_error('Le formulaire a expiré. Rechargez-le avant de réessayer.',403,true);
    $hash=hash('sha256',$token);
    $previous=$_SESSION['demo_receipts'][$hash]??null;
    if(is_array($previous)&&($previous['at']??0)>=time()-DEMO_TOKEN_TTL){
        if(($previous['state']??'')==='sent')
            demo_respond(['ok'=>true,'receipt'=>$previous['receipt'],'interest'=>demo_interest($previous['interest']??null),'message'=>$previous['message']??'Merci ! Votre demande a bien été transmise. Nous vous recontacterons par e-mail.']);
        if(($previous['state']??'')==='sending')demo_error('L’envoi est déjà en cours ou son résultat n’a pas encore été confirmé. Ne soumettez pas une nouvelle demande immédiatement.',409);
        demo_error('Le précédent envoi n’a pas été confirmé. Vous pouvez recharger le formulaire et réessayer si nécessaire.',503,true);
    }
    if(!is_string($_SESSION['demo_token']??null)||!hash_equals($_SESSION['demo_token'],$token)||($_SESSION['demo_token_at']??0)<time()-DEMO_TOKEN_TTL)
        demo_error('Le formulaire a expiré. Rechargez-le avant de réessayer.',403,true);
    try{$data=demo_validate($_POST);}catch(InvalidArgumentException $e){
        // Only previously validated types and bounded text may be echoed back.
        $safe=[];
        foreach(['name'=>100,'email'=>254,'organization'=>120,'interest'=>12] as $k=>$max)
            if(is_string($_POST[$k]??null)&&strlen($_POST[$k])<=$max*4)$safe[$k]=$_POST[$k];
        demo_error($e->getMessage(),422,false,$safe);
    }
    if(!demo_rate_take($dir,(string)($_SERVER['REMOTE_ADDR']??'unknown'))){
        header('Retry-After: 1800');
        demo_error('Trop de demandes ont été effectuées. Réessayez un peu plus tard.',429,false,$data);
    }
    $receipt=bin2hex(random_bytes(6));
    // Persist the attempt before SMTP. Replays of the same token cannot send again.
    $copy=demo_intent_copy($data['interest']);
    $_SESSION['demo_receipts'][$hash]=['at'=>time(),'state'=>'sending','receipt'=>$receipt,'interest'=>$data['interest'],'message'=>$copy['success']];
    unset($_SESSION['demo_token'],$_SESSION['demo_token_at']);
    if(!session_write_close())throw new RuntimeException('Unable to reserve the request');
    $sent=false;
    try{demo_send($data,$receipt);$sent=true;}catch(Throwable $e){error_log('[resosoin-demo] SMTP request not confirmed');}
    try{
        demo_session($dir);
        if(isset($_SESSION['demo_receipts'][$hash]))$_SESSION['demo_receipts'][$hash]['state']=$sent?'sent':'failed';
    }catch(Throwable $e){error_log('[resosoin-demo] receipt update unavailable');}
    if(!$sent)demo_error('L’envoi n’a pas pu être confirmé. Vous pouvez nous contacter à contact@lepotager.org ou recharger le formulaire et réessayer.',503,true,$data);
    demo_respond(['ok'=>true,'receipt'=>$receipt,'interest'=>$data['interest'],'message'=>$copy['success']]);
}catch(Throwable $e){
    error_log('[resosoin-demo] form unavailable');
    demo_respond(['ok'=>false,'message'=>'Le formulaire est temporairement indisponible. Réessayez plus tard ou contactez contact@lepotager.org.'],503);
}
