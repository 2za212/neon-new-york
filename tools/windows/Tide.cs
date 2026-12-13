using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using System.Collections.Generic;
using System.Security.Cryptography;
using System.Reflection;
using System.Runtime.Serialization;
using System.Runtime.Serialization.Json;
using System.Text.RegularExpressions;
[assembly:AssemblyTitle("赛博修仙传 · 上海篇")]
[assembly:AssemblyProduct("上海篇 · 万家灯火 · 09")]
[assembly:AssemblyVersion("1.0.9.0")]
[assembly:AssemblyInformationalVersion("万家灯火 · 09")]

internal static class Tide {
    const int Port=8791;
    const string Name="赛博修仙传 · 上海篇  |  万家灯火 · 09";
    const string MarketQuery="?walk=market";
    static readonly bool MarketFirst=String.Equals(Path.GetFileName(Application.ExecutablePath),"直达七街夜市.exe",StringComparison.OrdinalIgnoreCase);
    static readonly string Base=AppDomain.CurrentDomain.BaseDirectory;
    static readonly string Data=Path.Combine(Base,"游戏数据");
    static readonly Dictionary<string,string> Files=new Dictionary<string,string>(StringComparer.Ordinal);
    static readonly Dictionary<string,string> Checksums=new Dictionary<string,string>(StringComparer.Ordinal);
    const string Forever="private, max-age=31536000, immutable";
    const string Recheck="no-cache";
    static readonly Dictionary<string,string> Versions=new Dictionary<string,string>(StringComparer.Ordinal);
    [DataContract] sealed class Build {
        [DataMember] public Artifact[] artifacts {get;set;}
    }
    [DataContract] sealed class Artifact {
        [DataMember] public string path {get;set;}
        [DataMember] public string sha256 {get;set;}
        [DataMember] public long bytes {get;set;}
    }
    // Only the two fingerprint conventions emitted by the build qualify.
    // Match the exact path, without any query or fragment. GUIDs in pack
    // names are stable identities, so the associated JSON must stay fresh.
    static bool Fingerprinted(string key,string digest){
        if(digest==null||!Regex.IsMatch(digest,@"\A[a-f0-9]{64}\z"))return false;
        if(key=="/assets/bundles/"+digest+".bin")return true;
        return Regex.IsMatch(key,@"\A/assets/[A-Za-z0-9_][A-Za-z0-9_.-]*-[A-Za-z0-9_-]{8}\.(js|mjs|wasm|css|webp)\z");
    }
    static string EntityTag(string digest){return "\"sha256-"+digest+"\"";}
    static readonly Dictionary<string,string> Mime=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase) {
        {".html","text/html; charset=utf-8"},{".css","text/css; charset=utf-8"},{".mjs","application/javascript; charset=utf-8"},
        {".js","application/javascript; charset=utf-8"},{".wasm","application/wasm"},{".json","application/json; charset=utf-8"},
        {".png","image/png"},{".webp","image/webp"},{".ico","image/x-icon"},{".bin","application/octet-stream"},{".wgsl","text/plain"}
    };
    static TcpListener service;
    static volatile bool stop;
    static int clients;
    static string url,authority;
    static void Scan(DirectoryInfo folder,Dictionary<string,FileInfo> disk) {
        if((folder.Attributes&FileAttributes.ReparsePoint)!=0)
            throw new IOException("请将游戏数据完整解压到本地文件夹。");
        foreach(var entry in folder.EnumerateFileSystemInfos()){
            if((entry.Attributes&FileAttributes.ReparsePoint)!=0)
                throw new IOException("游戏数据中不能使用链接或目录联接。");
            if(entry is DirectoryInfo)Scan((DirectoryInfo)entry,disk);
            else disk.Add(entry.FullName.Substring(Data.Length+1).Replace('\\','/'),(FileInfo)entry);
        }
    }
    static void Index(bool check) {
        const string manifest="forgeax-dist.json";
        if(!Directory.Exists(Data))
            throw new IOException("请把整个压缩包解压到同一个文件夹，再双击启动游戏。");
        // Reuse the sizes from directory enumeration. Only --check reads all
        // payloads. Neither the manifest nor an HTTP path is joined to Data.
        var disk=new Dictionary<string,FileInfo>(StringComparer.Ordinal);
        Scan(new DirectoryInfo(Data),disk);
        if(!disk.ContainsKey(manifest))throw new IOException("未找到发行清单，请重新完整解压。");
        Files.Add("/"+manifest,disk[manifest].FullName);
        using(var f=disk[manifest].OpenRead()){
            var build=(Build)new DataContractJsonSerializer(typeof(Build)).ReadObject(f);
            if(build==null||build.artifacts==null)throw new IOException("发行清单无法读取。");
            foreach(var item in build.artifacts){
                FileInfo file;
                if(item==null||String.IsNullOrEmpty(item.path)||!disk.TryGetValue(item.path,out file)||
                   file.Length!=item.bytes||!Regex.IsMatch(item.sha256??"",@"\A[a-f0-9]{64}\z"))
                    throw new IOException("游戏数据不完整或与发行清单不符，请重新完整解压。");
                string k="/"+Uri.EscapeDataString(item.path).Replace("%2F","/");
                Files.Add(k,file.FullName);
                if(check)Checksums.Add(k,item.sha256);
                if(Fingerprinted(k,item.sha256))Versions.Add(k,item.sha256);
            }
        }
        if(!Files.ContainsKey("/index.html")||!Files.ContainsKey("/pack-index.json"))
            throw new IOException("游戏入口或资源目录缺失，请重新完整解压。");
        if(check&&Files.Count!=disk.Count)throw new IOException("游戏数据包含未列入发行清单的文件。");
    }
    static void Start(int port) {
        int workers,io;
        ThreadPool.GetMinThreads(out workers,out io);
        if(workers<8)ThreadPool.SetMinThreads(8,io);
        service=new TcpListener(IPAddress.Loopback,port);
        service.ExclusiveAddressUse=true;
        service.Start(128);
        url="http://127.0.0.1:"+((IPEndPoint)service.LocalEndpoint).Port+"/";
        authority=new Uri(url).Authority;
        Thread t=new Thread(delegate(){
            while(!stop)try{
                var client=service.AcceptTcpClient();
                if(Interlocked.Increment(ref clients)>24){Interlocked.Decrement(ref clients);client.Close();continue;}
                ThreadPool.QueueUserWorkItem(Serve,client);
            }catch(SocketException){if(!stop)Thread.Sleep(100);}catch(ObjectDisposedException){return;}
        });
        t.IsBackground=true;t.Start();
    }
    static void Out(Stream s,string line,string digest=null,bool keep=false) {
        string caching=digest==null?Recheck:Forever+"\r\nETag: "+EntityTag(digest);
        byte[] h=Encoding.ASCII.GetBytes("HTTP/1.1 "+line+"\r\nConnection: "+(keep?"keep-alive":"close")+"\r\nX-Content-Type-Options: nosniff\r\n"+
            "Cross-Origin-Opener-Policy: same-origin\r\nCross-Origin-Embedder-Policy: require-corp\r\n"+
            "Cross-Origin-Resource-Policy: same-origin\r\nCache-Control: "+caching+"\r\n\r\n");
        s.Write(h,0,h.Length);
    }
    static string ReadHeaderLine(StreamReader reader){
        // Enforce a bound while reading, including on speculative connections.
        var line=new StringBuilder(96);
        for(;;){
            int ch=reader.Read();
            if(ch=='\r')return reader.Read()=='\n'?line.ToString():null;
            if((ch<32&&ch!='\t')||ch==127||line.Length>=8192)return null;
            line.Append((char)ch);
        }
    }
    static void Serve(object state) {
        using(TcpClient c=(TcpClient)state)try{
            c.ReceiveTimeout=3000;c.SendTimeout=60000;c.NoDelay=true;
            using(var s=c.GetStream())
            using(var reader=new StreamReader(s,Encoding.ASCII,false,4096,true)){
              byte[] buf=null;
              for(int request=1;request<=64&&!stop;request++){
                var first=ReadHeaderLine(reader);
                if(first==null)return;
                var a=first.Split(' ');
                if(a.Length!=3||(a[0]!="GET"&&a[0]!="HEAD")||!a[1].StartsWith("/",StringComparison.Ordinal)||
                   (a[2]!="HTTP/1.1"&&a[2]!="HTTP/1.0")){
                    Out(s,"405 Method Not Allowed\r\nContent-Length: 0");return;
                }
                bool keep=request<64&&a[2]=="HTTP/1.1";
                string host=null,range=null,line,ifRange=null,ifNoneMatch=null;
                int total=0;
                while(!String.IsNullOrEmpty(line=ReadHeaderLine(reader))) {
                    total+=line.Length;if(total>32768)return;
                    // No request body, folded headers or duplicate authority on
                    // a reusable connection. Error responses always close it.
                    int split=line.IndexOf(':');
                    if(split<1||line.Substring(0,split).Trim().Length!=split||
                       line.StartsWith("Transfer-Encoding:",StringComparison.OrdinalIgnoreCase)||
                       (line.StartsWith("Content-Length:",StringComparison.OrdinalIgnoreCase)&&line.Substring(15).Trim()!="0")||
                       (host!=null&&line.StartsWith("Host:",StringComparison.OrdinalIgnoreCase))){
                        Out(s,"400 Bad Request\r\nContent-Length: 0");return;
                    }
                    if(line.StartsWith("Connection:",StringComparison.OrdinalIgnoreCase)&&
                       !line.Substring(11).Trim().Equals("keep-alive",StringComparison.OrdinalIgnoreCase))keep=false;
                    if(line.StartsWith("Host:",StringComparison.OrdinalIgnoreCase))host=line.Substring(5).Trim();
                    if(line.StartsWith("Range: bytes=",StringComparison.OrdinalIgnoreCase))range=line.Substring(13).Trim();
                    if(line.StartsWith("If-None-Match:",StringComparison.OrdinalIgnoreCase))ifNoneMatch=line.Substring(14).Trim();
                    if(line.StartsWith("If-Range:",StringComparison.OrdinalIgnoreCase))ifRange=line.Substring(9).Trim();
                }
                if(line==null)return;
                if(host!=authority){Out(s,"403 Forbidden\r\nContent-Length: 0");return;}
                string key=a[1].Split('?')[0];
                if(key=="/")key="/index.html";
                string file;
                if(!Files.TryGetValue(key,out file)){Out(s,"404 Not Found\r\nContent-Length: 0");return;}
                string digest;
                Versions.TryGetValue(key,out digest);
                string tag=digest==null?null:EntityTag(digest);
                if(tag!=null&&ifNoneMatch==tag){
                    Out(s,"304 Not Modified",digest,keep);
                    if(keep)continue;
                    return;
                }
                if(ifRange!=null&&ifRange!=tag)range=null;
                using(var f=File.OpenRead(file)){
                    string type;
                    if(!Mime.TryGetValue(Path.GetExtension(file),out type))type="application/octet-stream";
                    long start=0,end=f.Length-1;
                    string status="200 OK";
                    if(range!=null){
                        var r=range.Split('-');
                        bool valid=r.Length==2;
                        if(valid&&r[0]==""){
                            long suffix;valid=long.TryParse(r[1],out suffix)&&suffix>0;
                            start=Math.Max(0,f.Length-suffix);
                        }else if(valid){
                            valid=long.TryParse(r[0],out start)&&(r[1]==""||long.TryParse(r[1],out end));
                        }
                        end=Math.Min(end,f.Length-1);
                        if(!valid||start<0||start>end){
                            Out(s,"416 Range Not Satisfiable\r\nContent-Range: bytes */"+f.Length+"\r\nContent-Length: 0");return;
                        }
                        status="206 Partial Content\r\nContent-Range: bytes "+start+"-"+end+"/"+f.Length;
                    }
                    long left=end-start+1;
                    Out(s,status+"\r\nContent-Type: "+type+"\r\nContent-Length: "+left+"\r\nAccept-Ranges: bytes",digest,keep);
                    if(a[0]=="HEAD"){
                        if(keep)continue;
                        return;
                    }
                    f.Position=start;
                    if(buf==null||buf.Length<Math.Min(65536L,left))
                        buf=new byte[left<=8192?8192:65536];
                    while(left>0){
                        int n=f.Read(buf,0,(int)Math.Min(left,buf.Length));if(n<=0)return;
                        s.Write(buf,0,n);left-=n;
                    }
                }
                if(!keep)return;
              }
            }
        }catch(IOException){}catch(SocketException){}catch(UnauthorizedAccessException){}catch(ObjectDisposedException){}
        finally{Interlocked.Decrement(ref clients);}
    }
    static HttpWebResponse Fetch(string key,bool partial){
        var q=(HttpWebRequest)WebRequest.Create(url.TrimEnd('/')+key);
        q.Proxy=null;q.KeepAlive=false;
        q.CachePolicy=new System.Net.Cache.RequestCachePolicy(System.Net.Cache.RequestCacheLevel.BypassCache);
        if(partial)q.AddRange(1,17);
        return (HttpWebResponse)q.GetResponse();
    }
    static void CheckCache(HttpWebResponse r,string key,string digest){
        string policy=digest==null?Recheck:Forever;
        string tag=digest==null?null:EntityTag(digest);
        if(r.Headers["Cache-Control"]!=policy||r.Headers["ETag"]!=tag)
            throw new IOException("缓存策略校验失败 "+key);
    }
    static void VerifyConnection(){
        // Check two replies on one connection and an unnormalised path. A
        // WebRequest client would canonicalise the path before sending it.
        using(var c=new TcpClient()){
            c.ReceiveTimeout=5000;c.SendTimeout=5000;
            c.Connect(IPAddress.Loopback,new Uri(url).Port);
            using(var s=c.GetStream())
            using(var reply=new StreamReader(s,Encoding.ASCII,false,4096,true)){
                foreach(string path in new[]{"/"+MarketQuery,"/pack-index.json","/%2e%2e%2fTide.cs"}){
                    bool missing=path[1]=='%';
                    byte[] q=Encoding.ASCII.GetBytes("HEAD "+path+" HTTP/1.1\r\nHost: "+authority+"\r\nConnection: keep-alive\r\n\r\n");
                    s.Write(q,0,q.Length);
                    string status=reply.ReadLine(),line;
                    if(status==null||!status.StartsWith(missing?"HTTP/1.1 404 ":"HTTP/1.1 200 ",StringComparison.Ordinal))
                        throw new IOException("本地连接或入口路径校验失败 "+path);
                    do{line=reply.ReadLine();if(line==null)throw new EndOfStreamException();}while(line.Length!=0);
                }
            }
        }
    }
    static string Verify(){
        VerifyConnection();
        long bytes=0,cached=0;
        string bundle=null;
        using(var hash=SHA256.Create()){
            foreach(var pair in Files){
                using(var r=Fetch(pair.Key=="/index.html"?"/":pair.Key,false))
                using(var f=File.OpenRead(pair.Value)){
                    string digest=BitConverter.ToString(hash.ComputeHash(f)).Replace("-","").ToLowerInvariant();
                    string expected;
                    if(Checksums.TryGetValue(pair.Key,out expected)&&expected!=digest)
                        throw new IOException("文件内容与发行清单不符 "+pair.Key);
                    bool immutable=Fingerprinted(pair.Key,digest);
                    if(r.ContentLength!=f.Length||r.StatusCode!=HttpStatusCode.OK||
                       digest!=BitConverter.ToString(hash.ComputeHash(r.GetResponseStream())).Replace("-","").ToLowerInvariant())
                        throw new IOException("校验失败 "+pair.Key);
                    CheckCache(r,pair.Key,immutable?digest:null);
                    if(immutable){
                        cached+=f.Length;
                        if(f.Length>17&&pair.Key.StartsWith("/assets/bundles/",StringComparison.Ordinal))bundle=pair.Key;
                    }
                    bytes+=f.Length;
                }
            }
            if(bundle==null)throw new IOException("找不到带内容摘要的游戏资源。");
            foreach(string route in new[]{"/"+MarketQuery,"/?play=enemy-arena","/?asset="+bundle})
            using(var r=Fetch(route,false))
            using(var f=File.OpenRead(Files["/index.html"])){
                CheckCache(r,route,null);
                if(r.StatusCode!=HttpStatusCode.OK||r.ContentLength!=f.Length||
                   BitConverter.ToString(hash.ComputeHash(f))!=BitConverter.ToString(hash.ComputeHash(r.GetResponseStream())))
                    throw new IOException("入口校验失败 "+route);
            }
        }
        foreach(string key in new[]{"/pack-index.json",bundle})
        using(var r=Fetch(key,true)){
            CheckCache(r,key,key==bundle?Versions[key]:null);
            if((int)r.StatusCode!=206||r.ContentLength!=17)throw new IOException("Range "+key);
        }
        try{using(var r=Fetch("/Tide.cs",false)){throw new IOException("Unexpected response");}}
        catch(WebException e){using(var response=e.Response as HttpWebResponse){if(response==null||(int)response.StatusCode!=404)throw;}}
        return "PASS  "+Files.Count+" files  "+bytes+" bytes. HTTP GET vs disk SHA-256, partial range, private source 404.\r\n"+
               "Cache headers and ETags verified. "+Versions.Count+" immutable files  "+cached+" bytes. Entry pages and catalogs revalidate.\r\n"+
               "Release manifest SHA-256, connection reuse and canonical paths verified.";
    }
    static Color Col(string c){return ColorTranslator.FromHtml(c);}
    static void Open(string address){
        try{Process.Start(new ProcessStartInfo(address){UseShellExecute=true});}
        catch{MessageBox.Show("请在浏览器中打开 "+address,Name);}
    }
    static void Show(){
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        var form=new Form {Text=Name,StartPosition=FormStartPosition.CenterScreen,ClientSize=new Size(568,348),
           MaximizeBox=false,FormBorderStyle=FormBorderStyle.FixedSingle,BackColor=Col("#0a1423"),ForeColor=Color.White,
           Font=new Font("Microsoft YaHei UI",10f),AutoScaleMode=AutoScaleMode.Dpi};
        form.Paint+=delegate(object o,PaintEventArgs e){
            var g=e.Graphics;g.SmoothingMode=SmoothingMode.AntiAlias;
            using(var pen=new Pen(Col("#90603b"),1)){
                for(int r=46;r<100;r+=14)g.DrawEllipse(pen,473-r,58-r,2*r,2*r);
                for(double i=0;i<6.27;i+=Math.PI/12)g.DrawLine(pen,(float)(473+Math.Cos(i)*65),(float)(58+Math.Sin(i)*65),(float)(473+Math.Cos(i)*71),(float)(58+Math.Sin(i)*71));
            }
            using(var ink=new SolidBrush(Col("#ffd69d")))g.FillEllipse(ink,454,39,38,38);
        };
        Action<string,int,int,float,string> caption=(s,x,y,size,c)=>{
            form.Controls.Add(new Label{Text=s,Location=new Point(x,y),AutoSize=true,ForeColor=Col(c),Font=new Font("Microsoft YaHei UI",size),BackColor=Color.Transparent});
        };
        caption("弄 里 灯 火     /     0 6",31,29,9,"#6ccbc5");
        caption("赛博修仙传  ·  上海篇",27,58,21,"#ffe6c3");
        caption("游玩时请保留本窗口。切换入口前先关闭原游戏标签页。",33,121,10,"#bcece0");
        caption("读档或直达夜市时，会先准备落点附近的街区。",33,149,10,"#c5d2df");
        caption("继续主线请使用原浏览器，并选择同一个用户配置。",33,172,10,"#c5d2df");
        Action<string,string,int,bool> entry=(title,address,y,primary)=>{
            var open=new Button{Text=title,Location=new Point(34,y),Size=new Size(144,46),FlatStyle=FlatStyle.Flat,
                BackColor=Col(primary?"#ffc47e":"#8cdfcf"),ForeColor=Col("#142332"),Cursor=Cursors.Hand};
            open.FlatAppearance.BorderSize=0;
            open.Click+=delegate{Open(address);};
            form.Controls.Add(open);
            caption(address,188,y+14,9,"#c5d2df");
            var copy=new Button{Text="复制地址",Location=new Point(438,y),Size=new Size(96,46),FlatStyle=FlatStyle.Flat,
                BackColor=Col("#163344"),ForeColor=Col("#afdfd5"),Cursor=Cursors.Hand};
            copy.FlatAppearance.BorderSize=0;
            copy.Click+=delegate{
                try{Clipboard.SetText(address);copy.Text="已复制";}
                catch{MessageBox.Show(address,Name);}
            };
            copy.Leave+=delegate{copy.Text="复制地址";};
            form.Controls.Add(copy);
        };
        entry("进入主线",url,207,!MarketFirst);
        entry("直达七街夜市",url+MarketQuery,270,MarketFirst);
        form.Shown+=delegate{Open(MarketFirst?url+MarketQuery:url);};
        Application.Run(form);
    }
    [STAThread] static int Main(string[] args) {
        bool check=args.Length==2&&args[0]=="--check";
        try{
            Index(check);Start(check?0:Port);
            if(check)File.WriteAllText(args[1],Verify());else Show();return 0;
        }catch(Exception e){
            if(check)File.WriteAllText(args[1],e.ToString());
            else MessageBox.Show(e is SocketException?
                "本地端口 8791 正在使用。请回到已打开的「万家灯火 · 09」启动器，点「"+
                (MarketFirst?"直达七街夜市":"进入主线")+"」。\r\n如果启动的是旧版本，请先关闭旧版游戏页面和启动器，再重试。":e.Message,Name);
            return 1;
        }finally{stop=true;if(service!=null)service.Stop();}
    }
}
