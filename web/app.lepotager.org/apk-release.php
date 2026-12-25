<?php
declare(strict_types=1);
/* Fixed public release sources only. Never proxy arbitrary URLs or expose tokens. */
const APK_SOURCES = [
    'dendrila-visio' => ['repo'=>'dendrila-visio','asset'=>'dendrila-visio.apk','ttl'=>300],
    'verger-associations' => ['repo'=>'verger-associations','asset'=>'verger-associations.apk','ttl'=>600],
    'mon-manager-web' => ['repo'=>'lepotager-site-manager','ttl'=>600],
    'carte-terrain' => ['repo'=>'carte-terrain','ttl'=>300],
    'vevak' => ['repo'=>'vevak','ttl'=>600],
];
const APK_LOCAL = [
    'meds-mood'=>'Meds-Mood.apk',
    'scrabble-scores-fr'=>'Scrabble-Scores-FR.apk',
    'scrabble-scores-en'=>'Scrabble-Scores-EN.apk',
];
function apkLocal(string $id): ?array {
    $name = APK_LOCAL[$id] ?? null;
    if (!$name) return null;
    $base = __DIR__.'/downloads/'.$id.'/';
    $data = json_decode((string)@file_get_contents($base.'release.json'), true);
    if (!is_array($data) || !is_string($data['version']??null) ||
        !preg_match('/^[0-9]+\.[0-9]+\.[0-9]+(?:[-+][A-Za-z0-9.-]+)?$/D',$data['version']) ||
        !is_int($data['bytes']??null) || $data['bytes']<=0 || !is_file($base.$name) ||
        filesize($base.$name)!==$data['bytes']) return null;
    return ['version'=>$data['version'],'url'=>'/downloads/'.$id.'/'.$name];
}
function apkSelect(string $id, array $releases): ?array {
    $source=APK_SOURCES[$id]??null;
    if (!$source) return null;
    $best=null; $bestOrder=null;
    foreach($releases as $r) {
        if (!is_array($r) || ($r['draft']??true)!==false || empty($r['published_at']) || !is_string($r['tag_name']??null) || !is_array($r['assets']??null)) continue;
        $tag=$r['tag_name']; $name=$source['asset']??null; $version=null; $order=null;
        if ($id==='dendrila-visio') {
            if ($tag==='android-v0.1.0-test') { $version='0.1.0'; $order=0; }
            else { if (!preg_match('/^android-v([0-9]+\.[0-9]+\.[0-9]+)-build\.([1-9][0-9]*)$/D',$tag,$m)) continue;
            $version=$m[1].'-build.'.$m[2]; $order=(int)$m[2]; }
        } elseif ($id==='verger-associations') {
            if (!preg_match('/^v([0-9]+\.[0-9]+\.[0-9]+)$/D',$tag,$m)) continue;
            $version=$order=$m[1];
        } elseif ($id==='mon-manager-web') {
            if (!preg_match('/^v(([0-9]+\.[0-9]+\.[0-9]+)-beta\.[0-9]+)$/D',$tag,$m)) continue;
            $version=$order=$m[1];$name='mon-manager-web-'.$m[2].'-beta.apk';
        } elseif ($id==='carte-terrain') {
            // Stable native releases only, with the control files produced by the signing workflow.
            if (($r['prerelease']??true)!==false || !preg_match('/^android-v([0-9]+\.[0-9]+\.[0-9]+)$/D',$tag,$m)) continue;
            $version=$order=$m[1]; $name='carte-terrain-'.$version.'.apk';
            $controls=['SHA256SUMS.txt'=>false,'CERTIFICATE.txt'=>false];
            foreach ($r['assets'] as $control) {
                if (!is_array($control) || !is_string($control['name']??null)) continue;
                $cn=$control['name'];
                if (array_key_exists($cn,$controls) && ($control['state']??null)==='uploaded' &&
                    is_int($control['size']??null) && $control['size']>0 &&
                    ($control['browser_download_url']??null)==='https://github.com/jasmin-abernathy/carte-terrain/releases/download/'.$tag.'/'.$cn) $controls[$cn]=true;
            }
            if (in_array(false,$controls,true)) continue;
        } elseif ($id==='vevak') {
            if ($tag!=='beta') continue;
        }
        foreach($r['assets'] as $a) {
            if (!is_array($a) || ($a['state']??null)!=='uploaded' || !is_int($a['size']??null) || $a['size']<=0 || !is_string($a['name']??null)) continue;
            $assetName=$a['name'];
            if ($id==='vevak') {
                if (!preg_match('/^VeVak-([0-9]+\.[0-9]+\.[0-9]+)-foss-beta-[a-f0-9]{7,40}\.apk$/D',$assetName,$m)) continue;
                $version=$order=$m[1].'-beta';
            } elseif ($assetName!==$name) continue;
            $expected='https://github.com/jasmin-abernathy/'.$source['repo'].'/releases/download/'.$tag.'/'.$assetName;
            if (($a['browser_download_url']??'')!==$expected || $version===null || $order===null) continue;
            $better=$bestOrder===null || ($id==='dendrila-visio' ? $order>$bestOrder : version_compare((string)$order,(string)$bestOrder,'>'));
            if ($better) { $best=['version'=>$version,'url'=>$expected]; $bestOrder=$order; }
        }
    }
    return $best;
}
function apkFetch(string $id): ?array {
    if (!function_exists('curl_init')) return null;
    $repo=APK_SOURCES[$id]['repo'];
    $c=curl_init('https://api.github.com/repos/jasmin-abernathy/'.$repo.'/releases?per_page=50');
    if (!$c) return null;
    $body='';
    curl_setopt_array($c,[CURLOPT_CONNECTTIMEOUT=>3,CURLOPT_TIMEOUT=>7,CURLOPT_FOLLOWLOCATION=>false,
        CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2,
        CURLOPT_USERAGENT=>'Verger-APK-version/1.0',CURLOPT_HTTPHEADER=>['Accept: application/vnd.github+json','X-GitHub-Api-Version: 2022-11-28'],
        CURLOPT_WRITEFUNCTION=>static function($h,string $chunk)use(&$body):int {if(strlen($body)+strlen($chunk)>4000000)return 0;$body.=$chunk;return strlen($chunk);}]);
    $ok=curl_exec($c);$code=curl_getinfo($c,CURLINFO_RESPONSE_CODE);curl_close($c);
    if($ok===false||$code!==200)return null;
    $data=json_decode($body,true);
    return is_array($data)&&array_is_list($data)?apkSelect($id,$data):null;
}
function apkCached(string $id): ?array {
    // Private cache outside HTTP document root; separate cache per deployment.
    $dir=sys_get_temp_dir().'/verger-apk-'.hash('sha256',__DIR__);
    if (!is_dir($dir)) @mkdir($dir,0700);
    if (!is_dir($dir)||is_link($dir)) return apkFetch($id);
    $path=$dir.'/'.$id.'.json';$lock=@fopen($dir.'/'.$id.'.lock','c');
    if (!$lock) return apkFetch($id);
    try {
        if(!flock($lock,LOCK_EX))return apkFetch($id);
        $data=is_file($path)&&!is_link($path)&&filesize($path)<4096?json_decode((string)@file_get_contents($path),true):null;
        $now=time();$last=null;
        if(is_array($data)&&is_int($data['time']??null)&&$data['time']<=$now&&is_array($data['release']??null)){
            $rel=$data['release'];$repo=APK_SOURCES[$id]['repo'];
            if(is_string($rel['version']??null)&&preg_match('/^[0-9]+\.[0-9]+\.[0-9]+(?:[-+][A-Za-z0-9.-]+)?$/D',$rel['version'])&&
               is_string($rel['url']??null)&&preg_match('~^https://github\.com/jasmin-abernathy/'.preg_quote($repo,'~').'/releases/download/[A-Za-z0-9._-]+/[A-Za-z0-9._-]+\.apk$~D',$rel['url'])) {
                $last=$rel;
                if($now-$data['time']<APK_SOURCES[$id]['ttl'])return $rel+['stale'=>false];
            }
        }
        $fresh=apkFetch($id);
        if($fresh!==null){
            $tmp=tempnam($dir,'release-');
            if($tmp!==false){@chmod($tmp,0600);if(file_put_contents($tmp,json_encode(['time'=>$now,'release'=>$fresh]))!==false)@rename($tmp,$path);if(is_file($tmp))@unlink($tmp);}
            return $fresh+['stale'=>false];
        }
        // Do not falsely claim this is the current release during a network outage.
        return $last!==null?$last+['stale'=>true]:null;
    } finally {fclose($lock);}
}
if(PHP_SAPI==='cli'&&defined('APK_RELEASE_TEST'))return;
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
if(!in_array($_SERVER['REQUEST_METHOD']??'GET',['GET','HEAD'],true)){header('Allow: GET, HEAD');http_response_code(405);exit;}
$id=$_GET['app']??'';
if(!is_string($id)||(!isset(APK_SOURCES[$id])&&!isset(APK_LOCAL[$id]))){http_response_code(404);exit;}
try{$result=isset(APK_LOCAL[$id])?apkLocal($id):apkCached($id);}catch(Throwable $e){$result=null;}
if(($_GET['download']??'')==='1'){
    // The VeVak project intentionally does not offer unrestricted test distribution.
    if($id==='vevak'){http_response_code(404);exit;}
    if(!$result && $id==='carte-terrain'){header('Location: https://github.com/jasmin-abernathy/carte-terrain/releases',true,302);exit;}
    if(!$result){http_response_code(503);header('Content-Type: text/plain; charset=utf-8');echo 'Version APK temporairement indisponible. Réessayez plus tard.';exit;}
    header('Location: '.$result['url'],true,302);exit;
}
header('Content-Type: application/json; charset=utf-8');
if(!$result){http_response_code(503);echo '{"available":false}';exit;}
echo json_encode(['available'=>true,'version'=>$result['version'],'url'=>$id==='vevak'?null:$result['url'],'stale'=>$result['stale']??false],JSON_UNESCAPED_SLASHES);
