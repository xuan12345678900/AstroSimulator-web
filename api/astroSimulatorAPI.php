<?php
// 数据处理API
class AstroSimulatorAPI {
    private $dataDir;
    
    public function __construct() {
        $this->dataDir = __DIR__ . '/../data/';
        
        // 确保数据目录存在
        if (!file_exists($this->dataDir)) {
            mkdir($this->dataDir, 0755, true);
        }
    }
    
    // 获取可用的数据文件列表
    public function getDataFiles() {
        $files = [];
        if (is_dir($this->dataDir)) {
            $items = scandir($this->dataDir);
            foreach ($items as $item) {
                if ($item !== '.' && $item !== '..' && pathinfo($item, PATHINFO_EXTENSION) === 'txt') {
                    $files[] = [
                        'name' => $item,
                        'size' => filesize($this->dataDir . $item),
                        'modified' => filemtime($this->dataDir . $item)
                    ];
                }
            }
        }
        return $files;
    }
    
    // 上传数据文件
    public function uploadDataFile($file) {
        $targetPath = $this->dataDir . basename($file['name']);
        
        // 检查文件类型
        $fileType = pathinfo($targetPath, PATHINFO_EXTENSION);
        if ($fileType !== 'txt') {
            return ['success' => false, 'message' => '只支持TXT格式的文件'];
        }
        
        // 移动文件
        if (move_uploaded_file($file['tmp_name'], $targetPath)) {
            return ['success' => true, 'message' => '文件上传成功', 'path' => $targetPath];
        } else {
            return ['success' => false, 'message' => '文件上传失败'];
        }
    }
    
    // 获取数据文件内容
    public function getDataFileContent($filename) {
        $filepath = $this->dataDir . $filename;
        
        if (!file_exists($filepath)) {
            return ['success' => false, 'message' => '文件不存在'];
        }
        
        $content = file_get_contents($filepath);
        if ($content === false) {
            return ['success' => false, 'message' => '读取文件失败'];
        }
        
        return ['success' => true, 'content' => $content];
    }
    
    // 解析数据文件
    public function parseDataFile($filename) {
        $result = $this->getDataFileContent($filename);
        if (!$result['success']) {
            return $result;
        }
        
        $content = $result['content'];
        $lines = explode("\n", trim($content));
        
        if (count($lines) < 2) {
            return ['success' => false, 'message' => '数据文件格式不正确'];
        }
        
        $data = [];
        $bodyIndex = 0;
        $lineIndex = 0;
        $totalFrames = 0;
        
        while ($lineIndex < count($lines)) {
            // 读取帧数
            $frameCount = intval(trim($lines[$lineIndex]));
            if ($frameCount <= 0) {
                return ['success' => false, 'message' => '帧数无效'];
            }
            
            // 如果是第一个天体，记录总帧数
            if ($bodyIndex === 0) {
                $totalFrames = $frameCount;
            }
            
            $lineIndex++;
            
            // 初始化当前天体的数据
            $data[$bodyIndex] = [];
            
            // 读取当前天体的所有位置数据
            for ($i = 0; $i < $frameCount && $lineIndex < count($lines); $i++) {
                $line = trim($lines[$lineIndex]);
                $lineIndex++;
                
                if (empty($line)) continue;
                
                $parts = preg_split('/\s+/', $line);
                
                // 检查是否有时间戳（4个值）还是只有坐标（3个值）
                if (count($parts) >= 4) {
                    // 格式：时间戳 x y z
                    $timestamp = floatval($parts[0]);
                    $x = floatval($parts[1]);
                    $y = floatval($parts[2]);
                    $z = floatval($parts[3]);
                } elseif (count($parts) >= 3) {
                    // 格式：x y z（没有时间戳，使用索引作为时间戳）
                    $timestamp = $i; // 从0开始的时间戳
                    $x = floatval($parts[0]);
                    $y = floatval($parts[1]);
                    $z = floatval($parts[2]);
                } else {
                    // 格式不正确，跳过此行
                    continue;
                }
                
                $data[$bodyIndex][] = ['x' => $x, 'y' => $y, 'z' => $z, 'timestamp' => $timestamp];
            }
            
            $bodyIndex++;
        }
        
        return [
            'success' => true, 
            'data' => $data,
            'bodyCount' => count($data),
            'totalFrames' => $totalFrames
        ];
    }
    
    // 生成模拟数据（用于测试）
    public function generateSimulationData($bodyCount = 3, $frameCount = 100) {
        $data = [];
        
        // 物理常数
        $G = 6.67430e-11; // 引力常数
        $scale = 1e15; // 进一步增大缩放因子，使模拟在更合理范围内
        $dt = 0.05; // 减小时间步长，使模拟更稳定
        
        // 初始化天体数据
        $bodies = [];
        
        // 创建中心大质量天体（类似太阳）
        $bodies[] = [
            'mass' => 1.989e30 / $scale, // 太阳质量
            'pos' => [0, 0, 0],
            'vel' => [0, 0, 0]
        ];
        
        // 创建围绕中心天体运动的其他天体
        for ($i = 1; $i < $bodyCount; $i++) {
            // 随机轨道半径（天文单位转换为米）
            $radius = (0.3 + $i * 0.2) * 1.496e11 / $scale;
            
            // 随机初始角度
            $angle = mt_rand(0, 360) * M_PI / 180;
            
            // 初始位置
            $x = $radius * cos($angle);
            $y = $radius * sin($angle);
            $z = ($i % 2 == 0 ? 1 : -1) * $radius * 0.05 * sin($angle); // 减小Z轴变化
            
            // 计算轨道速度（基于圆轨道近似）
            $orbitalSpeed = sqrt($G * $bodies[0]['mass'] / $radius);
            
            // 速度方向垂直于位置向量
            $vx = -$orbitalSpeed * sin($angle);
            $vy = $orbitalSpeed * cos($angle);
            $vz = 0;
            
            // 随机质量（地球质量的倍数）
            $mass = (0.5 + mt_rand() / 2) * 5.972e24 / $scale;
            
            $bodies[] = [
                'mass' => $mass,
                'pos' => [$x, $y, $z],
                'vel' => [$vx, $vy, $vz]
            ];
        }
        
        // 模拟多体运动
        for ($frame = 0; $frame < $frameCount; $frame++) {
            // 计算每个天体受到的引力
            $forces = [];
            for ($i = 0; $i < $bodyCount; $i++) {
                $forces[$i] = [0, 0, 0];
                
                for ($j = 0; $j < $bodyCount; $j++) {
                    if ($i == $j) continue;
                    
                    // 计算距离向量
                    $dx = $bodies[$j]['pos'][0] - $bodies[$i]['pos'][0];
                    $dy = $bodies[$j]['pos'][1] - $bodies[$i]['pos'][1];
                    $dz = $bodies[$j]['pos'][2] - $bodies[$i]['pos'][2];
                    
                    // 计算距离
                    $r = sqrt($dx*$dx + $dy*$dy + $dz*$dz);
                    
                    // 避免除零错误
                    if ($r < 1e-10) continue;
                    
                    // 计算引力大小
                    $f = $G * $bodies[$i]['mass'] * $bodies[$j]['mass'] / ($r * $r);
                    
                    // 计算引力方向（单位向量）
                    $fx = $f * $dx / $r;
                    $fy = $f * $dy / $r;
                    $fz = $f * $dz / $r;
                    
                    // 累加引力
                    $forces[$i][0] += $fx;
                    $forces[$i][1] += $fy;
                    $forces[$i][2] += $fz;
                }
            }
            
            // 更新位置和速度
            for ($i = 0; $i < $bodyCount; $i++) {
                // 计算加速度
                $ax = $forces[$i][0] / $bodies[$i]['mass'];
                $ay = $forces[$i][1] / $bodies[$i]['mass'];
                $az = $forces[$i][2] / $bodies[$i]['mass'];
                
                // 更新速度
                $bodies[$i]['vel'][0] += $ax * $dt;
                $bodies[$i]['vel'][1] += $ay * $dt;
                $bodies[$i]['vel'][2] += $az * $dt;
                
                // 更新位置
                $bodies[$i]['pos'][0] += $bodies[$i]['vel'][0] * $dt;
                $bodies[$i]['pos'][1] += $bodies[$i]['vel'][1] * $dt;
                $bodies[$i]['pos'][2] += $bodies[$i]['vel'][2] * $dt;
                
                // 保存当前位置
                if (!isset($data[$i])) {
                    $data[$i] = [];
                }
                
                $data[$i][] = [
                    'x' => $bodies[$i]['pos'][0],
                    'y' => $bodies[$i]['pos'][1],
                    'z' => $bodies[$i]['pos'][2],
                    'timestamp' => $frame
                ];
            }
        }
        
        return $data;
    }
    
    // 保存模拟数据到文件
    public function saveSimulationData($data, $filename) {
        $filepath = $this->dataDir . $filename;
        
        $content = '';
        foreach ($data as $bodyData) {
            $content .= count($bodyData) . "\n";
            foreach ($bodyData as $position) {
                $content .= sprintf("%.10f %.10f %.10f %.10f\n", $position['timestamp'], $position['x'], $position['y'], $position['z']);
            }
        }
        
        $result = file_put_contents($filepath, $content);
        if ($result === false) {
            return ['success' => false, 'message' => '保存文件失败'];
        }
        
        return ['success' => true, 'message' => '文件保存成功', 'path' => $filepath];
    }
}

// 处理API请求
header('Content-Type: application/json');

$api = new AstroSimulatorAPI();
$action = isset($_GET['action']) ? $_GET['action'] : '';
$response = ['success' => false, 'message' => '未知操作'];

switch ($action) {
    case 'getFiles':
        $response = ['success' => true, 'files' => $api->getDataFiles()];
        break;
        
    case 'upload':
        if (isset($_FILES['file'])) {
            $response = $api->uploadDataFile($_FILES['file']);
        } else {
            $response = ['success' => false, 'message' => '没有上传文件'];
        }
        break;
        
    case 'getContent':
        $filename = isset($_GET['filename']) ? $_GET['filename'] : '';
        if (!empty($filename)) {
            $response = $api->getDataFileContent($filename);
        } else {
            $response = ['success' => false, 'message' => '缺少文件名参数'];
        }
        break;
        
    case 'parse':
        $filename = isset($_GET['filename']) ? $_GET['filename'] : '';
        if (!empty($filename)) {
            $response = $api->parseDataFile($filename);
        } else {
            $response = ['success' => false, 'message' => '缺少文件名参数'];
        }
        break;
        
    case 'generate':
        $bodyCount = isset($_GET['bodyCount']) ? intval($_GET['bodyCount']) : 3;
        $frameCount = isset($_GET['frameCount']) ? intval($_GET['frameCount']) : 100;
        $filename = isset($_GET['filename']) ? $_GET['filename'] : 'generated_data.txt';
        
        $data = $api->generateSimulationData($bodyCount, $frameCount);
        $response = $api->saveSimulationData($data, $filename);
        break;
        
    default:
        $response = ['success' => false, 'message' => '未知操作'];
        break;
}

echo json_encode($response);
?>