package expo.modules.samplemidi

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothManager
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanFilter
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.Context
import android.content.pm.PackageManager
import android.media.midi.MidiDevice
import android.media.midi.MidiDeviceInfo
import android.media.midi.MidiManager
import android.media.midi.MidiOutputPort
import android.media.midi.MidiReceiver
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.ParcelUuid
import android.util.Log
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.ConcurrentHashMap

private const val TAG = "SampleMidi"

// Serviço padrão do MIDI por Bluetooth LE (especificação BLE-MIDI)
private val BLE_MIDI_SERVICE: ParcelUuid = ParcelUuid.fromString("03B80E5A-EDE8-4B33-A751-6CE34EC4C700")

/**
 * Recebe mensagens de controladores MIDI (USB, Bluetooth LE e virtuais) pela API android.media.midi
 * e as repassa ao JavaScript pelo evento "onMidiMessage".
 * Bluetooth: o JS procura (startBluetoothScan), conecta (connectBluetoothDevice) e desconecta pelo endereço.
 */
class SampleMidiModule : Module() {
  private val mainHandler = Handler(Looper.getMainLooper())
  private val openDevices = ConcurrentHashMap<Int, MidiDevice>()
  private val openPorts = ConcurrentHashMap<Int, List<MidiOutputPort>>()
  private var deviceCallback: MidiManager.DeviceCallback? = null
  // Endereço Bluetooth -> id do dispositivo MIDI aberto por connectBluetoothDevice
  private val bluetoothIds = ConcurrentHashMap<String, Int>()
  // Conexões Bluetooth em andamento: evita várias tentativas simultâneas no mesmo aparelho
  // (a reconexão automática tenta de tempos em tempos)
  private val pendingBluetooth = ConcurrentHashMap.newKeySet<String>()
  private var scanCallback: ScanCallback? = null
  private val stopScanRunnable = Runnable { stopBluetoothScan() }

  private val bluetoothAdapter: BluetoothAdapter?
    get() = (context?.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager)?.adapter

  private val context: Context?
    get() = appContext.reactContext

  private val midiManager: MidiManager?
    get() {
      val ctx = context ?: return null
      if (!ctx.packageManager.hasSystemFeature(PackageManager.FEATURE_MIDI)) return null
      return ctx.getSystemService(Context.MIDI_SERVICE) as? MidiManager
    }

  override fun definition() = ModuleDefinition {
    Name("SampleMidi")

    Events("onMidiMessage", "onDevicesChanged", "onBluetoothDeviceFound", "onBluetoothScanStopped")

    OnCreate { registerDeviceCallback() }

    OnDestroy {
      stopBluetoothScan()
      unregisterDeviceCallback()
      openDevices.keys.toList().forEach { closeDevice(it) }
    }

    Function("isSupported") { midiManager != null }

    Function("getDevices") { devicesAsMaps() }

    AsyncFunction("openDevice") { id: Int, promise: Promise -> openDevice(id, promise) }

    Function("closeDevice") { id: Int -> closeDevice(id) }

    // --- Bluetooth LE ---

    Function("isBluetoothAvailable") { bluetoothAdapter != null }

    Function("isBluetoothEnabled") { bluetoothAdapter?.isEnabled == true }

    // Retorna null se a busca começou, ou o motivo: "unavailable", "disabled", "permission"
    Function("startBluetoothScan") { timeoutMs: Int -> startBluetoothScan(timeoutMs) }

    Function("stopBluetoothScan") { stopBluetoothScan() }

    AsyncFunction("connectBluetoothDevice") { address: String, promise: Promise -> connectBluetooth(address, promise) }

    Function("disconnectBluetoothDevice") { address: String ->
      bluetoothIds.remove(address)?.let { closeDevice(it) }
      emitDevicesChanged()
    }

    // Endereços Bluetooth conectados agora
    Function("getConnectedBluetoothAddresses") {
      bluetoothIds.filterValues { openDevices.containsKey(it) }.keys.toList()
    }
  }

  // --- Dispositivos ---

  @Suppress("DEPRECATION")
  private fun listDevices(): List<MidiDeviceInfo> {
    val mm = midiManager ?: return emptyList()
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      mm.getDevicesForTransport(MidiManager.TRANSPORT_MIDI_BYTE_STREAM).toList()
    } else {
      mm.devices.toList()
    }
  }

  private fun deviceToMap(info: MidiDeviceInfo): Map<String, Any?> {
    val props = info.properties
    val name = props.getString(MidiDeviceInfo.PROPERTY_NAME)
      ?: props.getString(MidiDeviceInfo.PROPERTY_PRODUCT)
      ?: "Dispositivo MIDI"
    val type = when (info.type) {
      MidiDeviceInfo.TYPE_USB -> "usb"
      MidiDeviceInfo.TYPE_BLUETOOTH -> "bluetooth"
      MidiDeviceInfo.TYPE_VIRTUAL -> "virtual"
      else -> "unknown"
    }
    return mapOf(
      "id" to info.id,
      "name" to name,
      "manufacturer" to props.getString(MidiDeviceInfo.PROPERTY_MANUFACTURER),
      "type" to type,
      // "Output" do ponto de vista do dispositivo: são as portas por onde o controlador ENVIA notas
      "outputPortCount" to info.outputPortCount,
      "isOpen" to openDevices.containsKey(info.id)
    )
  }

  private fun devicesAsMaps(): List<Map<String, Any?>> = listDevices().map { deviceToMap(it) }

  private fun emitDevicesChanged() {
    sendEvent("onDevicesChanged", mapOf("devices" to devicesAsMaps()))
  }

  @Suppress("DEPRECATION")
  private fun registerDeviceCallback() {
    val mm = midiManager ?: return
    if (deviceCallback != null) return
    val callback = object : MidiManager.DeviceCallback() {
      override fun onDeviceAdded(device: MidiDeviceInfo) {
        emitDevicesChanged()
      }

      override fun onDeviceRemoved(device: MidiDeviceInfo) {
        closeDevice(device.id)
        bluetoothIds.entries.removeIf { it.value == device.id }
        emitDevicesChanged()
      }
    }
    mm.registerDeviceCallback(callback, mainHandler)
    deviceCallback = callback
  }

  private fun unregisterDeviceCallback() {
    val callback = deviceCallback ?: return
    midiManager?.unregisterDeviceCallback(callback)
    deviceCallback = null
  }

  private fun openDevice(id: Int, promise: Promise) {
    val mm = midiManager
    if (mm == null) {
      promise.reject("ERR_MIDI_UNSUPPORTED", "Este aparelho não suporta MIDI.", null)
      return
    }
    if (openDevices.containsKey(id)) {
      promise.resolve(true)
      return
    }
    val info = listDevices().firstOrNull { it.id == id }
    if (info == null) {
      promise.reject("ERR_MIDI_NOT_FOUND", "Dispositivo MIDI $id não encontrado.", null)
      return
    }

    mm.openDevice(info, { device ->
      if (device == null) {
        promise.reject("ERR_MIDI_OPEN", "Não foi possível abrir o dispositivo MIDI.", null)
        return@openDevice
      }
      // Duas aberturas simultâneas do mesmo dispositivo: mantém só a primeira, senão as notas chegam em dobro
      if (openDevices.containsKey(id)) {
        try { device.close() } catch (e: Exception) { Log.w(TAG, "Falha ao fechar dispositivo duplicado", e) }
        promise.resolve(true)
        return@openDevice
      }
      val ports = (0 until info.outputPortCount).mapNotNull { index ->
        device.openOutputPort(index)?.also { port -> port.connect(MidiParser(id, ::emitMessage)) }
      }
      openDevices[id] = device
      openPorts[id] = ports
      Log.i(TAG, "Dispositivo $id aberto com ${ports.size} porta(s)")
      promise.resolve(true)
    }, mainHandler)
  }

  // --- Bluetooth LE ---

  @SuppressLint("MissingPermission")
  private fun startBluetoothScan(timeoutMs: Int): String? {
    val adapter = bluetoothAdapter ?: return "unavailable"
    if (!adapter.isEnabled) return "disabled"
    val scanner = adapter.bluetoothLeScanner ?: return "disabled"
    stopBluetoothScan(notify = false)

    val callback = object : ScanCallback() {
      override fun onScanResult(callbackType: Int, result: ScanResult) {
        val device = result.device
        val name = result.scanRecord?.deviceName
          ?: try { device.name } catch (e: SecurityException) { null }
        sendEvent(
          "onBluetoothDeviceFound",
          mapOf("address" to device.address, "name" to (name ?: device.address), "rssi" to result.rssi)
        )
      }

      override fun onScanFailed(errorCode: Int) {
        Log.w(TAG, "Busca Bluetooth falhou: $errorCode")
        stopBluetoothScan()
      }
    }
    val filters = listOf(ScanFilter.Builder().setServiceUuid(BLE_MIDI_SERVICE).build())
    val settings = ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build()
    try {
      scanner.startScan(filters, settings, callback)
    } catch (e: SecurityException) {
      return "permission"
    }
    scanCallback = callback
    mainHandler.postDelayed(stopScanRunnable, timeoutMs.toLong().coerceIn(1_000, 60_000))
    return null
  }

  @SuppressLint("MissingPermission")
  private fun stopBluetoothScan(notify: Boolean = true) {
    mainHandler.removeCallbacks(stopScanRunnable)
    val callback = scanCallback ?: return
    scanCallback = null
    try {
      bluetoothAdapter?.bluetoothLeScanner?.stopScan(callback)
    } catch (e: Exception) {
      Log.w(TAG, "Falha ao parar a busca Bluetooth", e)
    }
    if (notify) sendEvent("onBluetoothScanStopped", emptyMap<String, Any?>())
  }

  @SuppressLint("MissingPermission")
  private fun connectBluetooth(address: String, promise: Promise) {
    val mm = midiManager
    if (mm == null) {
      promise.reject("ERR_MIDI_UNSUPPORTED", "Este aparelho não suporta MIDI.", null)
      return
    }
    val adapter = bluetoothAdapter
    if (adapter == null || !adapter.isEnabled) {
      promise.reject("ERR_BT_DISABLED", "O Bluetooth está desligado.", null)
      return
    }
    bluetoothIds[address]?.let { id ->
      if (openDevices.containsKey(id)) {
        promise.resolve(id)
        return
      }
    }
    if (!pendingBluetooth.add(address)) {
      promise.reject("ERR_BT_PENDING", "Já existe uma conexão em andamento com esta pedaleira.", null)
      return
    }
    stopBluetoothScan()
    val device = try {
      adapter.getRemoteDevice(address)
    } catch (e: IllegalArgumentException) {
      pendingBluetooth.remove(address)
      promise.reject("ERR_BT_ADDRESS", "Endereço Bluetooth inválido.", e)
      return
    }
    // Se a pedaleira estiver desligada o sistema pode demorar (ou nunca responder): libera nova tentativa
    mainHandler.postDelayed({ pendingBluetooth.remove(address) }, 20_000)

    try {
      mm.openBluetoothDevice(device, { midiDevice ->
        pendingBluetooth.remove(address)
        if (midiDevice == null) {
          promise.reject("ERR_BT_CONNECT", "Não foi possível conectar à pedaleira.", null)
          return@openBluetoothDevice
        }
        val info = midiDevice.info
        val id = info.id
        // Se o JS já abriu este id pelo caminho comum (aviso de dispositivo novo), fica com esta conexão,
        // que é a dona do link Bluetooth, e fecha a outra para as mensagens não chegarem em dobro
        if (openDevices.containsKey(id)) {
          if (bluetoothIds[address] == id) {
            // Uma tentativa anterior (atrasada) já conectou: mantém a conexão existente
            try { midiDevice.close() } catch (e: Exception) { Log.w(TAG, "Falha ao fechar conexão duplicada", e) }
            promise.resolve(id)
            return@openBluetoothDevice
          }
          closeDevice(id)
        }
        val ports = (0 until info.outputPortCount).mapNotNull { index ->
          midiDevice.openOutputPort(index)?.also { port -> port.connect(MidiParser(id, ::emitMessage)) }
        }
        openDevices[id] = midiDevice
        openPorts[id] = ports
        bluetoothIds[address] = id
        Log.i(TAG, "Bluetooth $address conectado como dispositivo $id com ${ports.size} porta(s)")
        emitDevicesChanged()
        promise.resolve(id)
      }, mainHandler)
    } catch (e: SecurityException) {
      pendingBluetooth.remove(address)
      promise.reject("ERR_BT_PERMISSION", "Sem permissão para usar o Bluetooth.", e)
    }
  }

  private fun closeDevice(id: Int) {
    openPorts.remove(id)?.forEach { port ->
      try { port.close() } catch (e: Exception) { Log.w(TAG, "Falha ao fechar porta", e) }
    }
    openDevices.remove(id)?.let { device ->
      try { device.close() } catch (e: Exception) { Log.w(TAG, "Falha ao fechar dispositivo", e) }
    }
  }

  private fun emitMessage(message: Map<String, Any?>) {
    sendEvent("onMidiMessage", message)
  }
}

/**
 * Converte o fluxo de bytes MIDI em mensagens. Trata "running status"
 * (vários eventos com um só byte de status), ignora SysEx e mensagens de tempo real
 * (clock etc.) e repassa note on/off, control change e program change.
 */
private class MidiParser(
  private val deviceId: Int,
  private val emit: (Map<String, Any?>) -> Unit
) : MidiReceiver() {
  private var runningStatus = 0
  private var inSysex = false
  private val data = IntArray(2)
  private var dataCount = 0

  override fun onSend(msg: ByteArray, offset: Int, count: Int, timestamp: Long) {
    for (i in offset until offset + count) {
      val byte = msg[i].toInt() and 0xFF
      if (byte >= 0xF8) {
        // Tempo real (clock, start, stop...): pode aparecer no meio de outra mensagem, apenas ignora
      } else if (byte == 0xF0) {
        inSysex = true
        runningStatus = 0
      } else if (byte == 0xF7) {
        inSysex = false
      } else if (byte >= 0xF0) {
        // System common: ignora e cancela o running status
        runningStatus = 0
        dataCount = 0
      } else if (byte >= 0x80) {
        inSysex = false
        runningStatus = byte
        dataCount = 0
      } else if (!inSysex && runningStatus != 0) {
        data[dataCount++] = byte
        if (dataCount == dataLength(runningStatus)) {
          dispatch(runningStatus, data[0], if (dataCount > 1) data[1] else 0, timestamp)
          dataCount = 0
        }
      }
    }
  }

  private fun dataLength(status: Int) = when (status and 0xF0) {
    0xC0, 0xD0 -> 1
    else -> 2
  }

  private fun dispatch(status: Int, data1: Int, data2: Int, timestamp: Long) {
    val type = when (status and 0xF0) {
      0x90 -> if (data2 == 0) "noteOff" else "noteOn" // note on com velocity 0 = note off
      0x80 -> "noteOff"
      0xB0 -> "controlChange"
      0xC0 -> "programChange"
      else -> return
    }
    emit(
      mapOf(
        "type" to type,
        "channel" to (status and 0x0F) + 1,
        "data1" to data1, // nota / número do controle / programa
        "data2" to data2, // velocity / valor do controle
        "deviceId" to deviceId,
        "timestamp" to timestamp / 1_000_000.0 // ms
      )
    )
  }
}
