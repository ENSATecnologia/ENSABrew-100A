package br.com.ensa.brew;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.provider.Settings;
import android.view.WindowManager;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.IOException;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Serial port over classic Bluetooth (HC-05/HC-06). The pairing is done in the settings of the phone. */
@SuppressLint("MissingPermission") // asked in withPermission()
@CapacitorPlugin(name = "BluetoothLink", permissions = @Permission(alias = "bluetooth", strings = Manifest.permission.BLUETOOTH_CONNECT))
public class BluetoothLink extends Plugin {
    private static final UUID SERIAL_PORT = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private static final String OFF = "Ligue o Bluetooth do celular.";

    private final ExecutorService connecting = Executors.newSingleThreadExecutor();
    private final ExecutorService writing = Executors.newSingleThreadExecutor();
    private volatile BluetoothSocket current;

    @PluginMethod
    public void list(PluginCall call) {
        withPermission(call);
    }

    @PluginMethod
    public void connect(PluginCall call) {
        withPermission(call);
    }

    private void withPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && getPermissionState("bluetooth") != PermissionState.GRANTED) {
            requestPermissionForAlias("bluetooth", call, "permissionAnswered");
        } else {
            execute(call);
        }
    }

    @PermissionCallback
    private void permissionAnswered(PluginCall call) {
        if (getPermissionState("bluetooth") == PermissionState.GRANTED) execute(call);
        else call.reject("Permita o acesso a dispositivos próximos, nas configurações do aplicativo, para falar com o equipamento.");
    }

    private void execute(PluginCall call) {
        BluetoothManager manager = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        BluetoothAdapter adapter = manager == null ? null : manager.getAdapter();
        if (adapter == null) call.reject("Este celular não tem Bluetooth.");
        else if (!adapter.isEnabled()) call.reject(OFF);
        else if (call.getMethodName().equals("list")) listPaired(adapter, call);
        else open(adapter, call);
    }

    private void listPaired(BluetoothAdapter adapter, PluginCall call) {
        JSArray devices = new JSArray();
        for (BluetoothDevice device : adapter.getBondedDevices()) {
            if (device.getType() == BluetoothDevice.DEVICE_TYPE_LE) continue;
            String name = device.getName();
            devices.put(new JSObject().put("name", name == null ? device.getAddress() : name).put("address", device.getAddress()));
        }
        call.resolve(new JSObject().put("devices", devices));
    }

    private void open(BluetoothAdapter adapter, PluginCall call) {
        String address = call.getString("address", "");
        if (!BluetoothAdapter.checkBluetoothAddress(address)) {
            call.reject("Escolha o equipamento de novo.");
            return;
        }
        connecting.execute(() -> {
            close();
            BluetoothSocket socket = null;
            try {
                socket = adapter.getRemoteDevice(address).createRfcommSocketToServiceRecord(SERIAL_PORT);
                current = socket;
                socket.connect();
            } catch (IOException | SecurityException error) {
                if (current == socket) close();
                call.reject("Não foi possível conectar. Veja se o equipamento está ligado, perto do celular e sem outro celular conectado.");
                return;
            }
            BluetoothSocket opened = socket;
            new Thread(() -> read(opened), "bluetooth-read").start();
            call.resolve();
        });
    }

    private void read(BluetoothSocket socket) {
        byte[] buffer = new byte[1024];
        try {
            while (true) {
                int size = socket.getInputStream().read(buffer);
                if (size < 0) break;
                // One character for each byte: a letter can be split between two readings.
                notifyListeners("data", new JSObject().put("text", new String(buffer, 0, size, java.nio.charset.StandardCharsets.ISO_8859_1)));
            }
        } catch (IOException ignored) {
            // The link was lost or closed by the app.
        }
        // Closed by the app: "current" is already another one, or none.
        if (current == socket) {
            close();
            notifyListeners("closed", new JSObject());
        }
    }

    @PluginMethod
    public void write(PluginCall call) {
        BluetoothSocket socket = current;
        String text = call.getString("text", "");
        writing.execute(() -> {
            try {
                if (socket == null) throw new IOException("closed");
                for (byte[] piece : Pieces.of(text)) {
                    socket.getOutputStream().write(piece);
                    Thread.sleep(Pieces.PAUSE);
                }
                call.resolve();
            } catch (IOException | InterruptedException error) {
                call.reject("closed");
            }
        });
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        close();
        call.resolve();
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        getActivity().startActivity(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS));
        call.resolve();
    }

    /** The screen stays on during a brew, or the phone stops showing the news. */
    @PluginMethod
    public void keepAwake(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on"));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
        call.resolve();
    }

    private void close() {
        BluetoothSocket socket = current;
        current = null;
        try {
            if (socket != null) socket.close();
        } catch (IOException ignored) {
            // Nothing else to release.
        }
    }

    @Override
    protected void handleOnDestroy() {
        close();
        connecting.shutdownNow();
        writing.shutdownNow();
    }
}
