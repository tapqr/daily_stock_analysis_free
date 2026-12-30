# 云服务器 Docker 部署教程

从一台新的云服务器开始，把本项目（含 Web 界面、自选股管理页和每日定时分析）部署上线。

部署后的结构：

- 只运行一个容器 `dsa`，网页和定时任务都在里面。
- 所有配置都在 `data/runtime.env` 一个文件里。网页上的修改也写进这个文件，重建容器不会丢。
- 容器只监听服务器本机，外部通过 Nginx + HTTPS 或 SSH 隧道访问。

> 其他部署方式见 [部署指南](DEPLOY.md)，页面打不开时见 [云服务器 Web 界面访问指南](deploy-webui-cloud.md)。

## 0. 准备

| 项目 | 建议 |
| --- | --- |
| 系统 | Ubuntu 22.04 / 24.04 或 Debian 12，其他 Linux 也可以 |
| 配置 | 2 核 4G、硬盘 40G。内存只有 2G 时，建议先加 2G 以上的 swap 再构建 |
| 安全组 | 先只开放 SSH 端口（22）。**不要开放 8000** |
| 域名 | 可选。服务器在中国大陆时，域名需要先完成备案 |

以下命令都在云服务器上执行。如果直接用 `root` 登录，可以去掉命令里的 `sudo`。

## 1. 安装 Docker

```bash
sudo apt update && sudo apt install -y git curl
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh                     # 国内服务器改用：sudo sh get-docker.sh --mirror Aliyun
sudo systemctl enable --now docker
sudo docker version
```

**国内服务器**通常连不上 Docker Hub。这里不用额外设置，第 4 步会改用国内镜像。

## 2. 下载代码

```bash
git clone -b dev https://github.com/tapqr/daily_stock_analysis_free.git ~/dsa-deploy
cd ~/dsa-deploy
mkdir -p data logs reports
```

## 3. 准备配置

二选一：

```bash
# 方式 A：从模板新建
cp .env.example data/runtime.env

# 方式 B：沿用已有配置，在存放旧 .env 的电脑上执行
scp /path/to/.env 用户名@服务器IP:~/dsa-deploy/data/runtime.env
```

开启登录保护，并确认结果是 `true`：

```bash
sed -i 's/^ADMIN_AUTH_ENABLED=.*/ADMIN_AUTH_ENABLED=true/' data/runtime.env
grep '^ADMIN_AUTH_ENABLED=' data/runtime.env
```

再用 `nano data/runtime.env` 按需修改：

| 配置项 | 说明 |
| --- | --- |
| `STOCK_LIST` | 自选股，也可以上线后在网页「自选股」页管理 |
| 大模型 Key | AI 分析必须配置，写法见 [LLM 配置指南](LLM_CONFIG_GUIDE.md)，也可以上线后在设置页填写 |
| `SCHEDULE_ENABLED` | 改成 `true` 后每天自动分析 |
| `SCHEDULE_TIME` | 每天运行的时间，默认 `18:00`（北京时间） |
| 推送渠道 | 可选，见 [通知配置](notifications.md) |

> 这个文件里有 API Key，不要提交到 Git，也不要发给别人。

## 4. 构建镜像

海外服务器：

```bash
sudo docker build -f docker/Dockerfile -t dsa:local .
```

国内服务器先生成一份使用国内镜像和软件源的 Dockerfile，再构建。这份文件不需要访问 Docker Hub，但有一个 Python 依赖只能从 GitHub 下载，服务器仍要能访问 GitHub：

```bash
sed -e '/^# syntax=/d' \
    -e 's#^FROM \(node\|python\):#FROM docker.m.daocloud.io/library/\1:#' \
    -e 's#^RUN apt-get update#RUN sed -i "s@deb.debian.org@mirrors.aliyun.com@g" /etc/apt/sources.list.d/debian.sources \&\& apt-get update#' \
    -e 's#npm ci$#npm ci --registry=https://registry.npmmirror.com#' \
    -e 's#pip install -r#pip install -i https://mirrors.aliyun.com/pypi/simple/ -r#' \
    docker/Dockerfile > docker/Dockerfile.cn
sudo docker build -f docker/Dockerfile.cn -t dsa:local .
```

这里的基础镜像来自第三方加速站 DaoCloud。如果它不可用，把命令里的 `docker.m.daocloud.io` 换成你的云厂商提供的地址，再重新执行。

**服务器需要通过代理访问外网时**，构建命令要单独带上代理。`/etc/docker/daemon.json` 里的代理只用于拉取镜像，不会传给构建过程中的 `pip`、`npm`：

```bash
PROXY=http://代理IP:端口
sudo docker build \
  --build-arg HTTP_PROXY=$PROXY \
  --build-arg HTTPS_PROXY=$PROXY \
  --build-arg NO_PROXY=mirrors.aliyun.com,pypi.tuna.tsinghua.edu.cn,npmmirror.com \
  -f docker/Dockerfile.cn -t dsa:local .
```

`NO_PROXY` 里的国内软件源会直连，不走代理；换成其他源时，把它的域名也加进去。代理参数不能省略，因为有一个 Python 依赖只能从 GitHub 下载。代理地址不能写 `127.0.0.1`，在构建过程中它指的不是服务器本身。这些参数只在构建时有效，不会保存到镜像里。

构建要下载几百 MB 的依赖，耗时主要取决于网速。中断后重新执行同一条命令，已完成的步骤会直接复用。

<details>
<summary>服务器网络太慢，或内存不够构建</summary>

在另一台网络好、CPU 架构相同的机器上构建，再传到服务器：

```bash
docker save dsa:local | gzip | ssh 用户名@服务器IP 'gunzip | sudo docker load'
```

这条命令要求服务器上的 `sudo` 不需要输入密码。
</details>

## 5. 启动

把启动命令存成脚本，以后更新也用它：

```bash
cat > ~/dsa-start.sh <<'EOF'
#!/bin/sh
set -e
APP_DIR="$HOME/dsa-deploy"
sudo docker rm -f dsa >/dev/null 2>&1 || true
sudo docker run -d --name dsa --restart unless-stopped \
  -p 127.0.0.1:8000:8000 \
  -e ENV_FILE=/app/data/runtime.env \
  -v "$APP_DIR/data:/app/data" \
  -v "$APP_DIR/logs:/app/logs" \
  -v "$APP_DIR/reports:/app/reports" \
  --log-opt max-size=10m --log-opt max-file=3 \
  dsa:local python main.py --serve-only --host 0.0.0.0 --port 8000
EOF
chmod +x ~/dsa-start.sh
~/dsa-start.sh
```

等十几秒后检查，能返回内容就说明启动成功：

```bash
curl -f http://127.0.0.1:8000/api/health
```

> `127.0.0.1:8000:8000` 里的 `127.0.0.1` 不要去掉。Docker 开放的端口会绕过 `ufw`，去掉后 8000 端口可能直接暴露到公网。

**运行时也需要代理时**（例如使用 Gemini、Yahoo Finance），在 `data/runtime.env` 里改好前三行，再新增最后一行，然后重启容器。`daemon.json` 和构建时的代理对运行中的程序都不起作用：

```env
USE_PROXY=true
PROXY_HOST=代理IP
PROXY_PORT=代理端口
NO_PROXY=gtimg.cn,aicubes.cn,deepseek.com
```

东方财富、新浪、Tushare 等国内行情源会自动直连。腾讯行情、同花顺和 DeepSeek 不在自动直连的范围内，所以要写进 `NO_PROXY`。

## 6. 设置管理员密码

**在对外开放之前完成这一步**。没有设置过密码时，第一个打开网页的人就可以设置密码。

```bash
sudo docker exec -it -u dsa dsa python -m src.auth reset_password
sudo docker restart dsa
curl -s http://127.0.0.1:8000/api/v1/auth/status
```

输入密码时屏幕不会显示。最后一条命令的结果里应该有 `"authEnabled":true` 和 `"passwordSet":true`。忘记密码时也用这组命令重设。

## 7. 从外部访问

### 方式一：域名 + HTTPS（推荐）

1. 把域名解析到服务器公网 IP，在安全组开放 80 和 443 端口。

2. 告诉应用它前面有一层 Nginx，这样登录限流才能识别真实 IP，登录 Cookie 也只会走 HTTPS：

   ```bash
   echo 'TRUST_X_FORWARDED_FOR=true' | sudo tee -a ~/dsa-deploy/data/runtime.env
   sudo docker restart dsa
   ```

3. 安装 Nginx 和证书工具：

   ```bash
   sudo apt install -y nginx certbot python3-certbot-nginx
   ```

4. 新建 `/etc/nginx/conf.d/dsa.conf`，把 `your-domain.com` 换成你的域名：

   ```nginx
   server {
       listen 80;
       server_name your-domain.com;

       # 图片导入最大 5MB，Nginx 默认只允许 1MB
       client_max_body_size 10m;

       location / {
           proxy_pass http://127.0.0.1:8000;
           proxy_http_version 1.1;
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;

           # 分析进度和问股回答会持续输出，等待时间要长一些
           proxy_read_timeout 600s;
       }
   }
   ```

5. 启用配置并申请证书，certbot 会自动改好 HTTPS 并定期续期：

   ```bash
   sudo nginx -t && sudo systemctl reload nginx
   sudo certbot --nginx -d your-domain.com --redirect
   ```

打开 `https://your-domain.com`，用第 6 步的密码登录。

### 方式二：没有域名，用 SSH 隧道

适合只有自己用，不需要开放任何新端口。在**自己的电脑**上执行，并保持窗口打开：

```bash
ssh -L 8000:127.0.0.1:8000 用户名@服务器IP
```

然后在浏览器打开 `http://127.0.0.1:8000`。

不建议直接用 `http://公网IP:8000` 访问，这样登录密码会明文传输。

## 8. 上线检查

- [ ] 打开网页时要求登录。
- [ ] 在「自选股」页添加一只股票，执行 `~/dsa-start.sh` 重建容器后它还在。
- [ ] 用自己的电脑访问 `http://公网IP:8000`，应该打不开。
- [ ] 开启了定时分析时，执行 `sudo docker logs dsa 2>&1 | grep 'Next run'` 能看到下次运行时间。

## 日常维护

```bash
sudo docker logs -f --tail 100 dsa          # 看日志
sudo docker restart dsa                     # 重启
sudo docker stop dsa                        # 停止
sudo nano ~/dsa-deploy/data/runtime.env     # 改配置，保存后需要重启
```

### 更新版本

```bash
cd ~/dsa-deploy
git pull
sudo docker tag dsa:local dsa:prev          # 保留旧镜像，方便回退
sudo docker build -f docker/Dockerfile -t dsa:local . && ~/dsa-start.sh
```

国内服务器先重新执行第 4 步的 `sed` 命令，再把这里的 `docker/Dockerfile` 换成 `docker/Dockerfile.cn`；构建时用了代理的，同样带上第 4 步的 `--build-arg` 参数。

新版本有问题时，换回旧镜像：

```bash
sudo docker tag dsa:prev dsa:local && ~/dsa-start.sh
```

更新前建议先备份：旧镜像不一定能读取新版本改过的数据库。

### 备份和恢复

配置、登录密码和数据库都在 `data/`，报告在 `reports/`。先停止容器再打包，避免数据库只备份了一半：

```bash
sudo docker stop dsa
sudo tar czf ~/dsa-backup-$(date +%F).tar.gz -C ~/dsa-deploy data reports
sudo docker start dsa
```

备份文件里有 API Key，请妥善保管。恢复时先停止容器，解压到部署目录，再启动：

```bash
sudo docker stop dsa
sudo tar xzf ~/dsa-backup-日期.tar.gz -C ~/dsa-deploy
~/dsa-start.sh
```

## 常见问题

| 现象 | 处理 |
| --- | --- |
| 构建时卡在 `docker.io/...`，提示 `context deadline exceeded` | 连不上 Docker Hub，改用第 4 步的国内服务器命令 |
| 安装 Python 依赖时，下载 `github.com` 上的文件报 `403` 或超时 | 构建过程访问不了 GitHub，按第 4 步带上代理参数 |
| 构建时从 `docker.m.daocloud.io` 下载失败 | 稍后重试，或按第 4 步换一个镜像地址 |
| 构建时提示 `Killed` 或 `exit code 137` | 内存不足，增加 swap，或在其他机器上构建 |
| 容器反复重启 | 用 `sudo docker logs --tail 50 dsa` 看最后的报错 |
| Nginx 返回 `502` | 容器没有启动好，先执行第 5 步的健康检查 |
| 上传图片返回 `413` | Nginx 配置里缺少 `client_max_body_size` |
| 改了配置但没有变化 | 确认改的是 `data/runtime.env`，不是项目根目录的 `.env`，并且已经重启 |
| 登录提示尝试次数过多 | 连续输错 5 次会限制登录，5 分钟后再试 |
