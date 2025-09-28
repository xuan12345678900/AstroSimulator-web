class AstroSimulator {
    constructor(canvasId) {
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.controls = null;
        this.bodies = [];
        this.trails = [];
        this.isPlaying = false;
        this.playbackSpeed = 0.5;
        this.time = 0;
        this.animationId = null;
        this.data = [];
        this.currentFrame = 0;
        this.totalFrames = 0;
        this.showTrails = true;
        this.showGrid = true;
        this.canvasId = canvasId;
        
        // 跟随天体相关变量
        this.followingBody = null; // 当前跟随的天体索引，null表示不跟随
        this.followDistance = 50; // 跟随距离
        this.followHeight = 30; // 跟随高度
        
        this.init();
        this.setupEventListeners();
    }

    init() {
        // 创建场景
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x000000);

        // 创建相机
        const container = document.getElementById('container');
        this.camera = new THREE.PerspectiveCamera(
            75,
            container.clientWidth / container.clientHeight,
            0.1,
            1000000 // 增大远裁剪平面
        );
        this.camera.position.set(0, 5000, 3000); // 调整相机初始位置

        // 创建渲染器
        this.renderer = new THREE.WebGLRenderer({ 
            antialias: true,
            canvas: document.getElementById(this.canvasId)
        });
        this.renderer.setSize(container.clientWidth, container.clientHeight);

        // 添加轨道控制
        this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.05;

        // 添加环境光
        const ambientLight = new THREE.AmbientLight(0x404040);
        this.scene.add(ambientLight);

        // 添加定向光
        const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
        directionalLight.position.set(1, 1, 1).normalize();
        this.scene.add(directionalLight);

        // 添加网格
        this.gridHelper = new THREE.GridHelper(6000, 60, 0x444444, 0x222222);
        this.gridHelper.position.y = -150;
        this.scene.add(this.gridHelper);

        // 开始渲染循环
        this.animate();
    }

    setupEventListeners() {
        // 窗口大小调整
        window.addEventListener('resize', () => {
            this.onWindowResize();
        });
        
        // 添加双击事件监听器
        this.renderer.domElement.addEventListener('dblclick', (event) => {
            this.onDoubleClick(event);
        });
        
        // 添加鼠标滚轮事件监听器，用于调整跟随距离
        this.renderer.domElement.addEventListener('wheel', (event) => {
            if (this.followingBody !== null) {
                // 根据滚轮方向调整跟随距离，加大缩放阈值
                const delta = event.deltaY > 0 ? 15 : -15;
                this.followDistance = Math.max(10, Math.min(500, this.followDistance + delta));
                
                // 阻止默认行为，避免页面滚动
                event.preventDefault();
            }
        });
    }

    // 刷新数据文件列表
    refreshDataFiles() {
        this.showLoading('正在加载文件列表...');
        
        fetch('api/astroSimulatorAPI.php?action=getFiles')
            .then(response => response.json())
            .then(data => {
                this.hideLoading();
                if (data.success) {
                    this.updateFileList(data.files);
                } else {
                    this.showNotification('获取文件列表失败: ' + data.message, 'error');
                }
            })
            .catch(error => {
                this.hideLoading();
                this.showNotification('获取文件列表时出错: ' + error.message, 'error');
                console.error('获取文件列表时出错:', error);
            });
    }

    // 更新文件列表下拉框
    updateFileList(files) {
        const select = document.getElementById('dataFile');
        select.innerHTML = '<option value="">选择数据文件...</option>';
        
        files.forEach(file => {
            const option = document.createElement('option');
            option.value = file.name;
            option.textContent = file.name;
            select.appendChild(option);
        });
    }

    // 上传数据文件
    uploadDataFile(file) {
        if (!file) return;
        
        this.showLoading('正在上传文件...');
        
        const formData = new FormData();
        formData.append('file', file);
        
        fetch('api/astroSimulatorAPI.php?action=upload', {
            method: 'POST',
            body: formData
        })
        .then(response => response.json())
        .then(data => {
            this.hideLoading();
            if (data.success) {
                this.showNotification('文件上传成功', 'success');
                // 不再自动刷新文件列表
                // this.refreshDataFiles();
            } else {
                this.showNotification('文件上传失败: ' + data.message, 'error');
            }
        })
        .catch(error => {
            this.hideLoading();
            this.showNotification('上传文件时出错: ' + error.message, 'error');
            console.error('上传文件时出错:', error);
        });
    }

    // 加载数据文件
    loadDataFile(filename) {
        if (!filename) return;
        
        console.log("开始加载数据文件:", filename);
        this.showLoading('正在加载数据...');
        
        fetch(`api/astroSimulatorAPI.php?action=parse&filename=${encodeURIComponent(filename)}`)
            .then(response => response.json())
            .then(data => {
                console.log("数据加载完成:", data);
                this.hideLoading();
                if (data.success) {
                    console.log("数据处理开始...");
                    this.processData(data.data, data.bodyCount, data.totalFrames);
                    this.showNotification('数据加载成功', 'success');
                } else {
                    this.showNotification('加载数据失败: ' + data.message, 'error');
                }
            })
            .catch(error => {
                this.hideLoading();
                this.showNotification('加载数据时出错: ' + error.message, 'error');
                console.error('加载数据时出错:', error);
            });
    }

    // 生成测试数据
    generateTestData(bodyCount, frameCount) {
        this.showLoading('正在生成测试数据...');
        
        fetch(`api/astroSimulatorAPI.php?action=generate&bodyCount=${bodyCount}&frameCount=${frameCount}`)
            .then(response => response.json())
            .then(data => {
                this.hideLoading();
                if (data.success) {
                    this.showNotification('测试数据生成成功', 'success');
                    // 不再自动刷新文件列表
                    // this.refreshDataFiles();
                    // 自动加载生成的数据
                    const filename = data.path.split('/').pop();
                    this.loadDataFile(filename);
                } else {
                    this.showNotification('生成测试数据失败: ' + data.message, 'error');
                }
            })
            .catch(error => {
                this.hideLoading();
                this.showNotification('生成测试数据时出错: ' + error.message, 'error');
                console.error('生成测试数据时出错:', error);
            });
    }

    // 处理数据
    processData(data, bodyCount, totalFrames) {
        console.log("处理数据:", data);
        console.log("天体数量:", bodyCount);
        console.log("总帧数:", totalFrames);
        
        // 转换为相对坐标
        if (data.length > 0 && data[0] && data[0].length > 0) {
            // 获取第一个天体（中心天体）的初始位置
            const centerPos = data[0][0];
            
            // 为每个天体计算相对于中心天体的位置
            for (let i = 0; i < data.length; i++) {
                for (let j = 0; j < data[i].length; j++) {
                    // 计算相对于中心天体的位置
                    data[i][j].x = data[i][j].x - centerPos.x;
                    data[i][j].y = data[i][j].y - centerPos.y;
                    data[i][j].z = data[i][j].z - centerPos.z;
                }
            }
        }
        
        this.data = data;
        this.totalFrames = totalFrames;
        this.currentFrame = 0;
        
        // 更新帧滑块
        const frameSlider = document.getElementById('frameSlider');
        frameSlider.max = totalFrames - 1;
        frameSlider.value = 0;
        document.getElementById('frameValue').textContent = '0';
        
        // 创建天体
        this.createBodies(bodyCount);
        
        // 更新信息显示
        this.updateInfo();
    }

    // 创建天体
    createBodies(bodyCount) {
        console.log("创建天体，数据长度:", this.data.length);
        console.log("天体数量:", bodyCount);
        
        // 清除现有的天体和轨迹
        this.clearBodies();
        
        // 为每个天体创建球体和轨迹
        const colors = [0xff8080, 0xffff80, 0x80c0ff, 0x80ff80, 0xff80ff]; // 红色、黄色、蓝色、绿色、紫色
        
        for (let i = 0; i < bodyCount; i++) {
            console.log("创建天体", i, "数据长度:", this.data[i] ? this.data[i].length : 0);
            
            // 创建球体
            const geometry = new THREE.SphereGeometry(77, 32, 32); // 进一步减小球体大小，使其与网格比例更加协调
            const material = new THREE.MeshPhongMaterial({
                color: colors[i % colors.length],
                shininess: 30
            });
            const body = new THREE.Mesh(geometry, material);
            
            // 设置初始位置
            if (this.data[i] && this.data[i].length > 0) {
                const pos = this.data[i][0];
                console.log("天体", i, "初始位置:", pos);
                // 将普通对象转换为THREE.Vector3
                const vectorPos = new THREE.Vector3(pos.x, pos.y, pos.z);
                // 使用更小的缩放因子，使天体在网格范围内合理显示
                vectorPos.multiplyScalar(0.00000003); // 使用更小的缩放因子
                body.position.copy(vectorPos);
                console.log("天体", i, "缩放后位置:", body.position);
            } else {
                console.log("天体", i, "没有位置数据，使用默认位置");
                body.position.set(i * 50, 0, 0); // 使用默认位置
            }
            
            this.scene.add(body);
            this.bodies.push(body);
            
            // 创建轨迹
            const trailGeometry = new THREE.BufferGeometry();
            const trailMaterial = new THREE.LineBasicMaterial({
                color: colors[i % colors.length],
                transparent: true,
                opacity: 0.5
            });
            const trail = new THREE.Line(trailGeometry, trailMaterial);
            this.scene.add(trail);
            this.trails.push({
                line: trail,
                positions: []
            });
        }
        
        console.log("总共创建了", this.bodies.length, "个天体");
        
        // 确保场景中有天体
        if (this.bodies.length === 0) {
            console.error("没有创建任何天体！");
            // 创建一个默认天体
            const geometry = new THREE.SphereGeometry(77, 32, 32); // 进一步减小默认天体大小
            const material = new THREE.MeshPhongMaterial({ color: 0xff8080 });
            const body = new THREE.Mesh(geometry, material);
            body.position.set(0, 0, 0);
            this.scene.add(body);
            this.bodies.push(body);
            
            // 创建轨迹
            const trailGeometry = new THREE.BufferGeometry();
            const trailMaterial = new THREE.LineBasicMaterial({ color: 0xff8080 });
            const trail = new THREE.Line(trailGeometry, trailMaterial);
            this.scene.add(trail);
            this.trails.push({ line: trail, positions: [] });
        }
    }

    // 清除天体
    clearBodies() {
        // 清除天体
        for (const body of this.bodies) {
            this.scene.remove(body);
        }
        this.bodies = [];
        
        // 清除轨迹
        for (const trail of this.trails) {
            this.scene.remove(trail.line);
        }
        this.trails = [];
    }

    // 更新天体位置
    updateBodies() {
        console.log("updateBodies被调用，data.length:", this.data.length, "currentFrame:", this.currentFrame);
        
        if (this.data.length === 0) {
            console.log("没有数据，暂停播放");
            this.pause();
            return;
        }
        
        // 控制帧更新速度，稍微加快运动速度
        this.frameCounter = (this.frameCounter || 0) + 1;
        if (this.frameCounter % Math.max(1, Math.floor(1 / this.playbackSpeed)) !== 0) {
            console.log("帧计数器跳过更新，frameCounter:", this.frameCounter, "playbackSpeed:", this.playbackSpeed);
            return;
        }
        
        // 更新每个天体的位置
        for (let i = 0; i < this.bodies.length; i++) {
            if (i < this.data.length && this.currentFrame < this.data[i].length) {
                const pos = this.data[i][this.currentFrame];
                // 将普通对象转换为THREE.Vector3
                const vectorPos = new THREE.Vector3(pos.x, pos.y, pos.z);
                // 使用更小的缩放因子，使天体在网格范围内合理显示
                vectorPos.multiplyScalar(0.00000003); // 使用更小的缩放因子
                this.bodies[i].position.copy(vectorPos);
                
                // 更新轨迹
                if (this.showTrails) {
                    this.trails[i].positions.push(this.bodies[i].position.clone());
                    
                    // 限制轨迹长度
                    if (this.trails[i].positions.length > 500) {
                        this.trails[i].positions.shift();
                    }
                    
                    // 更新轨迹几何体
                    const geometry = new THREE.BufferGeometry().setFromPoints(this.trails[i].positions);
                    this.trails[i].line.geometry.dispose();
                    this.trails[i].line.geometry = geometry;
                    this.trails[i].line.visible = true;
                } else {
                    this.trails[i].line.visible = false;
                }
            }
        }
        
        // 更新时间显示，使用稍大的时间增量
        this.time += this.playbackSpeed * 0.11; // 稍微加快运动速度
        document.getElementById('timeInfo').textContent = this.time.toFixed(1);
        
        // 更新帧滑块
        document.getElementById('frameSlider').value = this.currentFrame;
        document.getElementById('frameValue').textContent = this.currentFrame;
        
        // 移动到下一帧，如果达到总帧数则循环到第一帧
        this.currentFrame++;
        if (this.currentFrame >= this.totalFrames) {
            this.currentFrame = 0;
            // 可选：重置时间或继续累加
            // this.time = 0; // 如果需要重置时间，取消注释这行
        }
    }

    // 播放
    play() {
        this.isPlaying = true;
        document.getElementById('playBtn').disabled = true;
        document.getElementById('pauseBtn').disabled = false;
        console.log("播放按钮被点击，isPlaying设置为:", this.isPlaying);
    }

    // 暂停
    pause() {
        this.isPlaying = false;
        document.getElementById('playBtn').disabled = false;
        document.getElementById('pauseBtn').disabled = true;
    }

    // 重置
    reset() {
        this.pause();
        this.time = 0;
        this.currentFrame = 0;
        
        // 重置天体位置
            for (let i = 0; i < this.bodies.length; i++) {
                if (i < this.data.length && this.data[i] && this.data[i].length > 0) {
                    const pos = this.data[i][0];
                // 将普通对象转换为THREE.Vector3
                const vectorPos = new THREE.Vector3(pos.x, pos.y, pos.z);
                // 使用更小的缩放因子，使天体在网格范围内合理显示
                vectorPos.multiplyScalar(0.00000003); // 使用更小的缩放因子
                this.bodies[i].position.copy(vectorPos);
                }
                
                // 清除轨迹
                this.trails[i].positions = [];
                const geometry = new THREE.BufferGeometry().setFromPoints(this.trails[i].positions);
                    this.trails[i].line.geometry.dispose();
                    this.trails[i].line.geometry = geometry;
                    this.trails[i].line.visible = false;
            }
        
        // 更新显示
        document.getElementById('timeInfo').textContent = '0.0';
        document.getElementById('frameSlider').value = 0;
        document.getElementById('frameValue').textContent = '0';
    }

    // 设置播放速度
    setPlaybackSpeed(speed) {
        this.playbackSpeed = speed;
    }

    // 设置当前帧
    setCurrentFrame(frame) {
        this.currentFrame = frame;
        this.time = frame * this.playbackSpeed;
        
        // 更新天体位置
        for (let i = 0; i < this.bodies.length; i++) {
            if (i < this.data.length && frame < this.data[i].length) {
                const pos = this.data[i][frame];
                // 将普通对象转换为THREE.Vector3
                const vectorPos = new THREE.Vector3(pos.x, pos.y, pos.z);
                // 使用更小的缩放因子，使天体在网格范围内合理显示
                vectorPos.multiplyScalar(0.00000003); // 使用更小的缩放因子
                this.bodies[i].position.copy(vectorPos);
                
                // 更新轨迹
                if (this.showTrails) {
                    // 清除现有轨迹
                    this.trails[i].positions = [];
                    
                    // 重建轨迹到当前帧
                    for (let j = 0; j <= frame; j++) {
                        if (j < this.data[i].length) {
                            const trailPos = this.data[i][j];
                            // 将普通对象转换为THREE.Vector3
                        const trailVectorPos = new THREE.Vector3(trailPos.x, trailPos.y, trailPos.z);
                        // 使用更小的缩放因子，使轨迹在网格范围内合理显示
                        trailVectorPos.multiplyScalar(0.00000003); // 使用更小的缩放因子
                        this.trails[i].positions.push(trailVectorPos);
                        }
                    }
                    
                    // 更新轨迹几何体
                    const geometry = new THREE.BufferGeometry().setFromPoints(this.trails[i].positions);
                    this.trails[i].line.geometry.dispose();
                    this.trails[i].line.geometry = geometry;
                    this.trails[i].line.visible = true;
                } else {
                    this.trails[i].line.visible = false;
                }
            }
        }
        
        // 更新显示
        document.getElementById('timeInfo').textContent = this.time.toFixed(1);
    }

    // 设置是否显示轨迹
    setShowTrails(show) {
        this.showTrails = show;
        
        // 更新所有轨迹的可见性
        for (const trail of this.trails) {
            trail.line.visible = show;
        }
    }

    // 设置是否显示网格
    setShowGrid(show) {
        this.showGrid = show;
        this.gridHelper.visible = show;
    }

    // 更新信息显示
    updateInfo() {
        document.getElementById('bodyCountInfo').textContent = this.bodies.length;
        document.getElementById('frameCountInfo').textContent = this.totalFrames;
    }

    // 显示加载提示
    showLoading(text) {
        const loading = document.getElementById('loading');
        const loadingText = document.getElementById('loadingText');
        loadingText.textContent = text;
        loading.style.display = 'block';
    }

    // 隐藏加载提示
    hideLoading() {
        const loading = document.getElementById('loading');
        loading.style.display = 'none';
    }

    // 显示通知
    showNotification(message, type = 'info') {
        const notification = document.getElementById('notification');
        notification.textContent = message;
        notification.className = type;
        notification.style.display = 'block';
        
        // 3秒后自动隐藏
        setTimeout(() => {
            notification.style.display = 'none';
        }, 3000);
    }

    // 窗口大小调整
    onWindowResize() {
        const container = document.getElementById('container');
        this.camera.aspect = container.clientWidth / container.clientHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(container.clientWidth, container.clientHeight);
    }
    
    // 设置跟随距离
    setFollowDistance(distance) {
        this.followDistance = distance;
    }
    
    // 设置跟随高度
    setFollowHeight(height) {
        this.followHeight = height;
    }
    
    // 停止跟随天体
    stopFollowing() {
        this.followingBody = null;
        document.getElementById('stopFollowBtn').style.display = 'none';
        
        // 重置相机位置和控制器目标
        this.camera.position.set(0, 100, 200);
        this.camera.lookAt(0, 0, 0);
        this.controls.target.set(0, 0, 0);
        this.controls.update();
        
        this.showNotification('已取消跟随天体', 'info');
    }
    
    // 双击事件处理
    onDoubleClick(event) {
        // 计算鼠标在归一化设备坐标中的位置
        const mouse = new THREE.Vector2();
        const rect = this.renderer.domElement.getBoundingClientRect();
        mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
        
        // 射线投射
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(mouse, this.camera);
        
        // 检测与天体的交点
        const intersects = raycaster.intersectObjects(this.bodies);
        
        if (intersects.length > 0) {
            // 获取被点击的天体索引
            const clickedBody = intersects[0].object;
            const bodyIndex = this.bodies.indexOf(clickedBody);
            
            if (bodyIndex !== -1) {
                // 切换跟随状态
                if (this.followingBody === bodyIndex) {
                    // 如果已经在跟随这个天体，则取消跟随
                    this.followingBody = null;
                    this.showNotification('已取消跟随天体', 'info');
                    document.getElementById('stopFollowBtn').style.display = 'none';
                } else {
                    // 开始跟随新的天体
                    this.followingBody = bodyIndex;
                    this.showNotification(`正在跟随天体 ${bodyIndex + 1}`, 'info');
                    document.getElementById('stopFollowBtn').style.display = 'inline-block';
                }
            }
        }
    }

    // 动画循环
    animate() {
        this.animationId = requestAnimationFrame(() => this.animate());
        
        if (this.isPlaying) {
            console.log("动画循环中，isPlaying为true，调用updateBodies");
            this.updateBodies();
        }
        
        // 如果正在跟随某个天体，更新相机位置
        if (this.followingBody !== null && this.followingBody < this.bodies.length) {
            const targetBody = this.bodies[this.followingBody];
            
            // 获取当前相机的朝向
            const cameraDirection = new THREE.Vector3();
            this.camera.getWorldDirection(cameraDirection);
            
            // 计算相机位置（在天体后方一定距离）
            const offset = new THREE.Vector3();
            offset.copy(cameraDirection).multiplyScalar(-this.followDistance);
            offset.y = this.followHeight;
            
            // 设置相机位置和朝向
            this.camera.position.copy(targetBody.position).add(offset);
            this.camera.lookAt(targetBody.position);
            
            // 设置控制器目标
            this.controls.target.copy(targetBody.position);
        }
        
        this.controls.update();
        this.renderer.render(this.scene, this.camera);
    }
}

// 初始化模拟器
window.addEventListener('DOMContentLoaded', () => {
    const simulator = new AstroSimulator('canvas');
    
    // 设置事件监听器
    // 播放按钮
    document.getElementById('playBtn').addEventListener('click', () => {
        simulator.play();
    });

    // 暂停按钮
    document.getElementById('pauseBtn').addEventListener('click', () => {
        simulator.pause();
    });

    // 重置按钮
    document.getElementById('resetBtn').addEventListener('click', () => {
        simulator.reset();
    });

    // 停止跟随按钮
    document.getElementById('stopFollowBtn').addEventListener('click', () => {
        simulator.stopFollowing();
    });

    // 速度滑块
    const speedSlider = document.getElementById('speedSlider');
    speedSlider.addEventListener('input', (e) => {
        const speed = parseFloat(e.target.value);
        simulator.setPlaybackSpeed(speed);
        document.getElementById('speedValue').textContent = speed.toFixed(1);
    });

    // 帧滑块
    const frameSlider = document.getElementById('frameSlider');
    frameSlider.addEventListener('input', (e) => {
        const frame = parseInt(e.target.value);
        simulator.setCurrentFrame(frame);
    });

    // 轨迹显示复选框
    const showTrailsCheckbox = document.getElementById('showTrails');
    showTrailsCheckbox.addEventListener('change', (e) => {
        simulator.setShowTrails(e.target.checked);
    });

    // 网格显示复选框
    const showGridCheckbox = document.getElementById('showGrid');
    showGridCheckbox.addEventListener('change', (e) => {
        simulator.setShowGrid(e.target.checked);
    });

    // 文件选择下拉框
    const dataFileSelect = document.getElementById('dataFile');
    dataFileSelect.addEventListener('change', (e) => {
        if (e.target.value) {
            simulator.loadDataFile(e.target.value);
        }
    });

    // 刷新文件列表按钮
    document.getElementById('refreshFiles').addEventListener('click', () => {
        simulator.refreshDataFiles();
    });

    // 文件上传
    const fileUploadInput = document.getElementById('uploadFile');
    document.getElementById('uploadBtn').addEventListener('click', () => {
        if (fileUploadInput.files.length > 0) {
            simulator.uploadDataFile(fileUploadInput.files[0]);
        } else {
            simulator.showNotification('请先选择要上传的文件', 'warning');
        }
    });

    // 初始化时加载文件列表
    simulator.refreshDataFiles();
    
    // 自动加载默认数据文件
    setTimeout(() => {
        const defaultFile = dataFileSelect.options[1];
        if (defaultFile) {
            dataFileSelect.value = defaultFile.value;
            simulator.loadDataFile(defaultFile.value);
        }
    }, 500);
    
    // 隐藏控制面板按钮
    document.getElementById('hideControlsBtn').addEventListener('click', () => {
        document.getElementById('controls').classList.add('hidden');
        document.getElementById('info').classList.add('hidden');
        document.getElementById('toggleControls').style.display = 'block';
    });
    
    // 显示控制面板按钮
    document.getElementById('toggleControls').addEventListener('click', () => {
        document.getElementById('controls').classList.remove('hidden');
        document.getElementById('info').classList.remove('hidden');
        document.getElementById('toggleControls').style.display = 'none';
    });
    
    // 关闭欢迎弹窗
    document.getElementById('closeWelcome').addEventListener('click', () => {
        document.getElementById('welcomeModal').style.display = 'none';
        // 保存已访问状态，下次不再显示
        localStorage.setItem('welcomeShown', 'true');
    });
    
    // 检查是否是首次访问，如果是则显示欢迎弹窗
    if (!localStorage.getItem('welcomeShown')) {
        document.getElementById('welcomeModal').style.display = 'flex';
    } else {
        document.getElementById('welcomeModal').style.display = 'none';
    }
});