package br.com.ensa.brew;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class PiecesTest {
    @Test
    public void messageArrivesWholeInPiecesThatFitTheSerialPort() {
        for (int size : new int[] {0, 1, 48, 49, 96, 511}) {
            StringBuilder text = new StringBuilder();
            for (int i = 0; i < size; i++) text.append((char) ('A' + i % 26));
            StringBuilder arrived = new StringBuilder();
            for (byte[] piece : Pieces.of(text.toString())) {
                assertTrue(piece.length > 0 && piece.length < 64);
                arrived.append(new String(piece, java.nio.charset.StandardCharsets.US_ASCII));
            }
            assertEquals(text.toString(), arrived.toString());
        }
    }
}
