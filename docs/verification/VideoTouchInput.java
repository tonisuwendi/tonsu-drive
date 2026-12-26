import android.os.SystemClock;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.MotionEvent;

import java.lang.reflect.Method;

/** Android 13 emulator helper. Run via adb shell app_process, outside the app. */
public final class VideoTouchInput {
  private final Object inputManager;
  private final Method injectInputEvent;

  private VideoTouchInput() throws ReflectiveOperationException {
    Class<?> type = Class.forName("android.hardware.input.InputManager");
    inputManager = type.getMethod("getInstance").invoke(null);
    injectInputEvent = type.getMethod("injectInputEvent", InputEvent.class, int.class);
  }

  private void send(long down, int action, float x, float y) throws ReflectiveOperationException {
    MotionEvent event = MotionEvent.obtain(down, SystemClock.uptimeMillis(), action, x, y, 0);
    event.setSource(InputDevice.SOURCE_TOUCHSCREEN);
    try {
      // Wait until the event is delivered before starting the next interval.
      if (!(Boolean) injectInputEvent.invoke(inputManager, event, 2)) {
        throw new IllegalStateException("Android rejected touch input");
      }
    } finally {
      event.recycle();
    }
  }

  private void tap(int x, int y) throws ReflectiveOperationException {
    long down = SystemClock.uptimeMillis();
    send(down, MotionEvent.ACTION_DOWN, x, y);
    SystemClock.sleep(35);
    send(down, MotionEvent.ACTION_UP, x, y);
  }

  private void drag(int x, int y, int endX, int endY, int hold, boolean cancel)
      throws ReflectiveOperationException {
    long down = SystemClock.uptimeMillis();
    send(down, MotionEvent.ACTION_DOWN, x, y);
    for (int step = 1; step <= 12; step++) {
      SystemClock.sleep(40);
      float progress = step / 12f;
      send(down, MotionEvent.ACTION_MOVE, x + (endX - x) * progress, y + (endY - y) * progress);
    }
    SystemClock.sleep(hold);
    send(down, cancel ? MotionEvent.ACTION_CANCEL : MotionEvent.ACTION_UP, endX, endY);
  }

  public static void main(String[] args) throws ReflectiveOperationException {
    VideoTouchInput input = new VideoTouchInput();
    int x = Integer.parseInt(args[1]);
    int y = Integer.parseInt(args[2]);
    switch (args[0]) {
      case "double":
        input.tap(x, y);
        SystemClock.sleep(85);
        input.tap(x, y);
        break;
      case "single":
        input.tap(x, y);
        break;
      case "swipe":
      case "cancel":
        int endX = Integer.parseInt(args[3]);
        int endY = Integer.parseInt(args[4]);
        int hold = args.length > 5 ? Integer.parseInt(args[5]) : 100;
        input.drag(x, y, endX, endY, hold, args[0].equals("cancel"));
        break;
      default:
        throw new IllegalArgumentException("Use single, double, swipe, or cancel");
    }
  }
}
