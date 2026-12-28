package br.com.ensa.brew;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(BluetoothLink.class);
        super.onCreate(savedInstanceState);
    }
}
