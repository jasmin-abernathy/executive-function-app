<?php
declare(strict_types=1);
define('APK_RELEASE_TEST',true);
require __DIR__.'/../web/app.lepotager.org/apk-release.php';
function check(bool $test,string $name):void{if(!$test)throw new RuntimeException($name);}
function fake(string $repo,string $tag,string $name,bool $draft=false):array{return ['tag_name'=>$tag,'draft'=>$draft,'published_at'=>'2026-12-13','assets'=>[['name'=>$name,'state'=>'uploaded','size'=>42,'browser_download_url'=>"https://github.com/jasmin-abernathy/$repo/releases/download/$tag/$name"]]];}
$initial=fake('dendrila-visio','android-v0.1.0-test','dendrila-visio.apk');
check(apkSelect('dendrila-visio',[$initial])['version']==='0.1.0','original test APK');
$old=fake('dendrila-visio','android-v0.1.1-build.9','dendrila-visio.apk');
$new=fake('dendrila-visio','android-v0.1.1-build.10','dendrila-visio.apk');
$draft=fake('dendrila-visio','android-v0.1.1-build.11','dendrila-visio.apk',true);
$other=fake('dendrila-visio','v0.5.0','dendrila-visio-install.zip');
check(apkSelect('dendrila-visio',[$old,$new,$draft,$other])['version']==='0.1.1-build.10','select newest verified APK');
$v1=fake('verger-associations','v0.4.9','verger-associations.apk');
$v2=fake('verger-associations','v0.4.19','verger-associations.apk');
check(apkSelect('verger-associations',[$v1,$v2])['version']==='0.4.19','semantic order');
$m=fake('lepotager-site-manager','v0.1.5-beta.1','mon-manager-web-0.1.5-beta.apk');
check(apkSelect('mon-manager-web',[$m])['version']==='0.1.5-beta.1','mon manager beta');
$vv=fake('vevak','beta','VeVak-0.3.15-foss-beta-0a75d41.apk');
check(apkSelect('vevak',[$vv])['version']==='0.3.15-beta','VeVak named binary');
$new['assets'][0]['browser_download_url']='https://example.org/dendrila-visio.apk';
check(apkSelect('dendrila-visio',[$new])===null,'reject foreign destination');
function ct(string $version, bool $draft=false, bool $pre=false):array {
    $tag='android-v'.$version;
    $release=fake('carte-terrain',$tag,'carte-terrain-'.$version.'.apk',$draft);
    $release['prerelease']=$pre;
    foreach (['CERTIFICATE.txt','SHA256SUMS.txt'] as $name) {
        $release['assets'][]=fake('carte-terrain',$tag,$name)['assets'][0];
    }
    return $release;
}
$ctOld=ct('1.3.0'); $ctNew=ct('1.3.10'); $ctOther=ct('1.3.2');
$ctDraft=ct('2.0.0',true); $ctPre=ct('3.0.0',false,true);
$ctMissing=ct('4.0.0'); array_pop($ctMissing['assets']);
$ctForeign=ct('5.0.0');$ctForeign['assets'][0]['browser_download_url']='https://example.org/carte-terrain-5.0.0.apk';
$ctCandidate=ct('6.0.0');$ctCandidate['assets'][0]['name']='carte-terrain-6.0.0-candidate.apk';
$ctIncomplete=ct('7.0.0');$ctIncomplete['assets'][1]['state']='new';
check(apkSelect('carte-terrain',[$ctOld])['version']==='1.3.0','existing stable APK');
$selected=apkSelect('carte-terrain',[$ctOther,$ctNew,$ctOld,$ctDraft,$ctPre,$ctMissing,$ctForeign,$ctCandidate,$ctIncomplete]);
check($selected['version']==='1.3.10' && $selected['url']==='https://github.com/jasmin-abernathy/carte-terrain/releases/download/android-v1.3.10/carte-terrain-1.3.10.apk','automatic semver selection; reject draft, beta, incomplete controls, candidate and foreign URL');
check(apkSelect('carte-terrain',[$ctMissing,$ctPre,$ctDraft])===null,'no eligible APK');
echo "APK release selection tests passed\n";
